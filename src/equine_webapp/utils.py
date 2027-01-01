# Copyright (c) 2026 Massachusetts Institute of Technology
# SPDX-License-Identifier: MIT

import os
import pickle
import threading
import time
import uuid

import pandas as pd
import torch
from torch.utils.data import TensorDataset
import equine as eq
from pathlib import Path
from typing import Optional

from equine_webapp.architectures import TransformersEncoder # the module registers the architectures that model files name
from equine_webapp.media import get_classes, list_media, read_media
from equine_webapp.model_manager import model_manager

MAX_RUN_BYTES = 20 * 2**30 # of the data of all runs together

class Config:
    MODEL_EXT: str = ".eq"
    OUTPUT_FOLDER: str
    SCHEMA_PATH: str

    def __init__(self):
        dir_path = os.path.dirname(os.path.realpath(__file__))
        self.SCHEMA_PATH = os.path.join(dir_path, "graphql/types")
        if os.environ.get('TESTING') == "True":
            self.OUTPUT_FOLDER = os.path.join(dir_path, "tests/temp")
        else:
            self.OUTPUT_FOLDER = os.path.join(dir_path, "webapp-output")
            
        self.MODEL_FOLDER_PATH = os.path.join(self.OUTPUT_FOLDER, "models/") #pylint: disable=no-member
        self.ENCODER_FOLDER_PATH = os.path.join(self.OUTPUT_FOLDER, "encoders/") #pylint: disable=no-member
        self.UPLOAD_FOLDER_PATH = os.path.join(self.OUTPUT_FOLDER, "uploads/") #pylint: disable=no-member
        self.RUN_FOLDER_PATH = os.path.join(self.OUTPUT_FOLDER, "runs/") #pylint: disable=no-member
        Path(self.MODEL_FOLDER_PATH).mkdir(parents=True, exist_ok=True)
        Path(self.ENCODER_FOLDER_PATH).mkdir(parents=True, exist_ok=True)
        Path(self.UPLOAD_FOLDER_PATH).mkdir(parents=True, exist_ok=True)
        Path(self.RUN_FOLDER_PATH).mkdir(parents=True, exist_ok=True)

SERVER_CONFIG = Config()

class SampleDataset:
    def __init__(self, tensor_dataset, filenames, column_headers, sampling_rate=None):
        self.dataset = tensor_dataset
        self.filenames = filenames
        self.column_headers = column_headers
        self.sampling_rate = sampling_rate # of recordings, None for other data

# The classes besides tensors that torch.load accepts, in data files and in the data of a run
torch.serialization.add_safe_globals([SampleDataset, TensorDataset])


def combine_data_files(filename_list, is_train=False, column_names=None):
    """Read uploaded tables and tensors as one dataset. Returns it, and the name of the class of each example of training
    files, else None. The columns of each table are put in the order of column_names, or of the first table."""
    if len(filename_list) == 0:
        raise ValueError("There are no data files. Select at least one.")

    dataset_list = []
    dataset_filenames = []
    labels = [] if is_train else None

    for filename in filename_list:
        file_path = get_upload_path(filename)
        file_ext = os.path.splitext(filename)[1]
        if file_ext == ".csv":
            try:
                dataframe = pd.read_csv(file_path)
            except ValueError as error:
                raise ValueError(f"Data file '{filename}' is not a readable .csv file: {error}") from error
            if len(dataframe) == 0:
                raise ValueError(f"Data file '{filename}' has no rows below its headings. Add one row for each example.")

            if is_train:
                label_columns = [name for name in ("label", "labels") if name in dataframe]
                if len(label_columns) != 1:
                    problem = "has both a 'label' and a 'labels' column" if label_columns else "has no 'label' column"
                    raise ValueError(f"Data file '{filename}' {problem}. Put the class of each row in one column with the heading 'label'.")
                labels += read_label_column(file_path, dataframe.pop(label_columns[0]).name, filename)

            if column_names is None: column_names = list(dataframe.columns)
            dataframe = order_columns(dataframe, column_names, filename)
            text_columns = [str(name) for name in dataframe if not pd.api.types.is_numeric_dtype(dataframe[name])]
            if text_columns:
                raise ValueError(f"Data file '{filename}' has columns that are not numbers: {', '.join(text_columns)}. Remove them or replace their values with numbers.")
            tensor_dataset = TensorDataset(torch.from_numpy(dataframe.to_numpy(dtype=float)))

        elif file_ext == ".pt":
            try:
                data = torch.load(file_path, map_location="cpu", weights_only=True)
            except (pickle.UnpicklingError, RuntimeError, OSError, EOFError) as error:
                raise ValueError(f"Data file '{filename}' holds more than tensors, or is not a complete file from torch.save. Save your data again as a Tensor or TensorDataset.") from error
            if isinstance(data, TensorDataset):
                tensors = data.tensors
            elif isinstance(data, torch.Tensor): # this is a Tensor
                tensors = (data,)
            else:
                raise ValueError(f"Data file '{filename}' has unsupported data type {type(data).__name__}. Please package your data as a Tensor or TensorDataset")

            if is_train and len(tensors) < 2:
                raise ValueError(f"Data file '{filename}' has no labels. Save a TensorDataset that holds the inputs and their labels.")
            if any(tensor.layout != torch.strided or tensor.is_meta for tensor in tensors):
                raise ValueError(f"Data file '{filename}' has a sparse or meta tensor. Save your data again as dense tensors.")
            if tensors[0].dim() < 2:
                raise ValueError(f"Data file '{filename}' has shape {tuple(tensors[0].shape)}. Save one row of features for each example.")
            if is_train:
                labels += name_labels(tensors[1])
            tensor_dataset = TensorDataset(tensors[0])
        else:
            raise ValueError(f"Data file '{filename}' has unsupported file type '{file_ext}'. Upload .csv or .pt files.")

        if len(tensor_dataset.tensors[0]) == 0:
            raise ValueError(f"Data file '{filename}' has no examples. Add at least one.")
        if 0 in tensor_dataset.tensors[0].shape[1:]:
            raise ValueError(f"Data file '{filename}' has no features. Add at least one column of numbers besides the labels.")
        if not tensor_dataset.tensors[0].isfinite().all():
            raise ValueError(f"Data file '{filename}' has missing or infinite values. Fill them in or remove their rows.")
        dataset_filenames += [filename]*len(tensor_dataset.tensors[0])
        dataset_list.append(tensor_dataset)

    shapes = [tuple(data.tensors[0].shape[1:]) for data in dataset_list]
    if len(set(shapes)) > 1:
        raise ValueError(f"The examples in the data files have different shapes: {', '.join(f'{shape} in {name!r}' for name, shape in zip(filename_list, shapes))}. Upload files with the same features.")
    tensor_dataset = TensorDataset(torch.concat([data.tensors[0] for data in dataset_list], dim=0)) #TODO Typechecking?

    return SampleDataset(tensor_dataset, dataset_filenames, column_names), labels


def order_columns(dataframe, names, filename):
    """Put the columns of a table in the order of these names. It must have exactly these columns."""
    missing = [name for name in names if name not in dataframe]
    others = [name for name in dataframe if name not in names]
    if missing or others:
        differences = " ".join(
            f"{title}: {', '.join(map(repr, columns[:5]))}{f' and {len(columns) - 5} more' if len(columns) > 5 else ''}."
            for title, columns in (("Missing", missing), ("Unknown", others)) if columns
        )
        raise ValueError(f"Data file '{filename}' has other columns than expected. {differences} Use the same column names in all files, as in the training data, and remove other columns.")
    return dataframe[names]


def read_label_column(path, heading, filename):
    """Get the name of the class of each row of a .csv file."""
    texts = pd.read_csv(path, dtype=str, keep_default_na=False, usecols=[heading])[heading].str.strip()
    if (texts == "").any():
        raise ValueError(f"Data file '{filename}' has no label in row {(texts == '').argmax() + 1} of its data. Give the row its class or remove it.")
    numbers = pd.to_numeric(texts, errors="coerce")
    if numbers.notna().all():
        return name_labels(torch.from_numpy(numbers.to_numpy()))
    return [str(int(number)) if number.is_integer() and abs(number) < 2**53 else text for number, text in zip(numbers.tolist(), texts)]


def name_labels(labels):
    """Get labels that are whole numbers as text."""
    if labels.dim() != 1:
        raise ValueError(f"The labels have shape {tuple(labels.shape)}. Upload one whole number for each example.")
    if labels.is_floating_point():
        refused = labels[~((labels == labels.round()) & (labels.abs() < 2**53))]
        if len(refused) > 0:
            raise ValueError(f"The labels must be whole numbers below 2**53, and one is {refused[0].item()}. Give each class a whole number.")
        labels = labels.long()
    return [str(label) for label in labels.tolist()]


def index_classes(labels):
    """Replace the names of classes by their indices, 0 to C-1, and return them with the name of each class."""
    try:
        classes = sorted(set(labels), key=int)
    except ValueError:
        classes = sorted(set(labels))
    indices = {name: index for index, name in enumerate(classes)}
    return torch.tensor([indices[name] for name in labels]), classes


def get_upload_path(filename):
    path = get_file_path(SERVER_CONFIG.UPLOAD_FOLDER_PATH, filename)
    if not os.path.isfile(path):
        raise ValueError(f"Data file '{filename}' is not on the server. Upload it again.")
    return path


def read_samples(filenames, model, is_labeled=False):
    """Read uploaded data files as a model expects its inputs. Returns the samples, the inputs, and the name of the class of
    each if the files are labeled like training files, else None."""
    network = model.embedding_model
    if not isinstance(network, TransformersEncoder):
        samples, classes = combine_data_files(filenames, is_labeled, model.get_feature_names())
        # transform the samples if necessary here
        return samples, samples.dataset.tensors[0].to(next(network.parameters()).dtype), classes
    if len(filenames) == 0:
        raise ValueError("There are no data files. Select at least one.")
    found, _ = list_media([(get_upload_path(name), name) for name in filenames], network.modality)
    classes = get_classes(found, network.modality) if is_labeled else None
    inputs = read_media(found, network.modality, network.get_reader(), network.shape)
    return SampleDataset(TensorDataset(inputs), [name for _, _, name in found], [], get_sampling_rate(model)), inputs, classes


def get_input_type(model):
    """Get what a model reads: the modality of its encoder, "table" if its training examples are rows of numbers, or None
    if they are something else or the model has none."""
    if isinstance(model.embedding_model, TransformersEncoder):
        return model.embedding_model.modality
    try:
        return "table" if all(examples.dim() == 2 for examples in model.get_support().values()) else None
    except ValueError:
        return None


def get_sampling_rate(model):
    """Get the samples per second of the recordings that a model reads, None for a model that reads other data."""
    return getattr(model.embedding_model, "processor", {}).get("sampling_rate")


run_lock = threading.Lock()
last_run_id = 0

def new_run_id():
    """Get the time in seconds, or the number after the last run if that is not later."""
    global last_run_id
    with run_lock:
        last_run_id = max(int(time.time()), last_run_id + 1)
        return last_run_id

def save_run(run_id, samples):
    """Save the data of a run, and remove that of the oldest runs beyond MAX_RUN_BYTES."""
    path = get_run_path(run_id)
    torch.save(samples, path)
    runs = sorted(Path(SERVER_CONFIG.RUN_FOLDER_PATH).glob("*_run_data.pt"), key=lambda run: run.stat().st_mtime, reverse=True)
    size = 0
    for run in runs:
        size += run.stat().st_size
        if size > MAX_RUN_BYTES and run != Path(path):
            run.unlink()


def get_support_example_from_data_index(model_name, data_index):
    data_index = int(data_index)
    assert data_index >= 0
    
    model = load_model(model_name)
    support = model.get_support()
    feature_names = model.get_feature_names()

    # data_index counts the support examples of all the classes, in the order of the classes
    support_examples = [example for examples in support.values() for example in examples]
    assert len(support_examples) > data_index

    # inverse transform support_examples[data_index] if necessary here
    return support_examples[data_index], support, feature_names

def get_sample_from_data_index(run_id, data_index, model_name:Optional[str]=None):
    data_index = int(data_index)
    assert data_index >= 0

    feature_names = None
    if model_name is not None:
        feature_names = load_model(model_name).get_feature_names()

    run_path = get_run_path(run_id)
    if not os.path.isfile(run_path):
        raise ValueError(f"The data of run {run_id} is not on the server. Analyze the data files again.")
    sample_dataset = torch.load(run_path, weights_only=True)
    assert len(sample_dataset.dataset) > data_index
    
    return sample_dataset.dataset[data_index][0], sample_dataset, feature_names

def load_model(model_name:str):
    return model_manager.get_model(get_model_path(model_name), lambda path: open_model(path, model_name))

def open_model(path, model_name):
    """Load a model from a file. An error about the file calls it model_name."""
    try:
        model = eq.load_equine_model(path)
    except eq.LegacyFormatError as error:
        raise ValueError(
            f"Model file '{model_name}' was saved by EQUINE 0.1 and must be converted once. "
            "Run python -m equine.upgrade on it as shown in "
            "https://github.com/mit-ll-responsible-ai/equine-webapp#converting-models-from-equine-01, "
            "then upload the converted file. Convert only files you trust."
        ) from error
    except ValueError as error:
        raise ValueError(str(error).replace(path, model_name)) from error
    if isinstance(model.embedding_model, TransformersEncoder):
        model.embedding_model.known = {} # an encoder takes long, and the pages ask for the same examples again
    return model

def get_model_path(model_name:str):
    model_file = model_name if model_name.endswith(SERVER_CONFIG.MODEL_EXT) else model_name + SERVER_CONFIG.MODEL_EXT
    model_path = get_file_path(SERVER_CONFIG.MODEL_FOLDER_PATH, model_file)
    if not os.path.isfile(model_path):
        raise ValueError(f"Model file '{model_file}' is not on the server. Upload it or train a new model.")
    return model_path

def get_run_path(run_id):
    return os.path.join(SERVER_CONFIG.RUN_FOLDER_PATH, f"{int(run_id)}_run_data.pt")

def get_file_path(folder:str, filename:str):
    """Get the path of a file directly inside a folder. A name that leads anywhere else is refused."""
    if filename in ("", ".", "..") or "\\" in filename or "\0" in filename or os.path.basename(filename) != filename:
        raise ValueError(f"'{filename}' is not a file name. Use a name without slashes or null characters.")
    if len(filename.encode()) > 255:
        raise ValueError(f"The name '{filename[:20]}...' takes {len(filename.encode())} bytes, and a file name holds at most 255. Use a shorter name.")
    return os.path.join(folder, filename)

def save_upload(file, folder:str, check=None):
    """Save an uploaded file under its name, replacing a file of that name once the upload is complete and check, which
    gets the path of the new file, has not raised an error."""
    path = get_file_path(folder, file.filename)
    partial_path = os.path.join(folder, f".{uuid.uuid4().hex}.upload")
    try:
        file.save(partial_path)
        if check: check(partial_path)
        os.replace(partial_path, path)
    finally:
        Path(partial_path).unlink(missing_ok=True)

def get_class_names(model):
    """Get the name of each class of a model by its label, in the order of the columns of its predictions."""
    labels = range(model.num_outputs) if isinstance(model, eq.EquineGP) else model.get_support().keys()
    label_names = model.get_label_names()
    if label_names is not None and len(label_names) != len(labels):
        print(f"The number of label names ({len(label_names)}) does not match the number of classes ({len(labels)}) of the model. The server will ignore the label names.")
        label_names = None
    return dict(zip(labels, label_names if label_names is not None else map(str, labels)))
