# Copyright (c) 2026 Massachusetts Institute of Technology
# SPDX-License-Identifier: MIT
import filecmp
import os
import re
import threading
import unicodedata
import warnings
from collections import Counter
from contextlib import contextmanager

import torch
import equine as eq
from equine.architectures import MAX_HIDDEN_LAYERS
from equine.utils import generate_model_metrics

from equine_webapp.architectures import TransformersEncoder, to_buffer_name
from equine_webapp.encoders import get_encoder_folder, read_encoder, save_encoder
from equine_webapp.media import get_classes, list_media, read_media
from equine_webapp.training_processes import run_in_training_process
from equine_webapp.utils import (
    SERVER_CONFIG, combine_data_files, get_class_names, get_file_path, get_upload_path, index_classes, load_model, new_run_id, open_model, read_samples, save_run, save_upload
)

# What startTraining uses for each model type when the request does not say
TRAINING_DEFAULTS = {
    "EquineProtonet": {"episodes": 1000, "support_size": 25},
    "EquineGP": {"episodes": 100, "support_size": 10},
}
# The smallest values that each model type trains with
TRAINING_MINIMUMS = {
    "EquineProtonet": {"emb_out_dim": 1, "support_size": 2},
    "EquineGP": {"emb_out_dim": 3, "support_size": 1},
}

ENCODER_EMB_OUT_DIM = 64 # the default for the output of a pretrained encoder
MIN_DEFAULT_SUPPORT = 5 # of an EquineProtonet, if the smallest class is small

models_lock = threading.Lock() # no model is stored or reserved between the check of a name and the storage or reservation
names_in_training = set() # of the models that are being trained now, as fold writes them

def fold(name):
    """Write a name the same way for all names that can be one file, such as A.eq and a.eq."""
    return unicodedata.normalize("NFC", name.casefold())

def resolve_upload_model(_, info, model_file, replace=False):
    if not model_file.filename.endswith(SERVER_CONFIG.MODEL_EXT):
        raise ValueError(f"'{model_file.filename}' is not a model file. Upload one whose name ends in {SERVER_CONFIG.MODEL_EXT}.")

    def check(path):
        open_model(path, model_file.filename)
        stored_path = get_file_path(SERVER_CONFIG.MODEL_FOLDER_PATH, model_file.filename)
        if fold(model_file.filename) in names_in_training:
            raise ValueError(f"The server is training a model named '{model_file.filename}' now. Rename your file, or upload it when the training has ended.")
        if not replace and os.path.isfile(stored_path) and not filecmp.cmp(path, stored_path, shallow=False):
            with refusals_about("replace"):
                raise ValueError(f"The server already has another model named '{model_file.filename}'. Rename your file, or set replace to true to replace that model.")

    with models_lock:
        save_upload(model_file, SERVER_CONFIG.MODEL_FOLDER_PATH, check)
    return {"success" : True}

def resolve_upload_file(_, info, file):
    save_upload(file, SERVER_CONFIG.UPLOAD_FOLDER_PATH)
    return {"success" : True}

def resolve_upload_encoder(_, info, name, files):
    return {"input_types": save_encoder(name, files)}

def resolve_run_inference(_, info, model_name, sample_filenames):
    run_id = new_run_id()

    # load the model
    model = load_model(model_name)

    # run inference on the samples
    sample_dataset, inputs, _ = read_samples(sample_filenames, model)
    predictions = model.predict(inputs)

    # get the string names of the labels that the model was trained on
    class_names = get_class_names(model).values()
    
    # this list will hold all the samples data to send back to the client
    samples_json = []

    # loop through all the samples
    for sample_idx in range(len(sample_dataset.dataset)):
        json_data = {
            "coordinates": predictions.embeddings[sample_idx],
            "input_data": {
                "file": sample_dataset.filenames[sample_idx],
                "data_index" : sample_idx
            },
            "labels": [{
                "label": class_name,
                "confidence": d,
            } for class_name,d in zip(class_names, predictions.classes[sample_idx])],
            "ood": predictions.ood_scores[sample_idx]
        }

        samples_json.append(json_data)

    save_run(run_id, sample_dataset)

    return {
        "samples": samples_json,
        "version": eq.__version__,
        "run_id" : run_id
    }


def resolve_test_model(_, info, model_name, filenames):
    run_id = new_run_id()
    model = load_model(model_name)
    class_names = get_class_names(model)
    names = list(class_names.values()) # in the order of the columns of the predictions
    labels = {name: label for label, name in class_names.items()}

    sample_dataset, inputs, true_names = read_samples(filenames, model, is_labeled=True)
    unknown = sorted(set(true_names) - set(names))
    if unknown:
        raise ValueError(f"The files have examples of classes that the model does not know, such as {', '.join(unknown[:5])}. It knows {', '.join(names)}. Name the classes as in the training files, and leave out the examples of other classes.")

    predictions = model.predict(inputs)
    metrics = generate_model_metrics(predictions, torch.tensor([labels[name] for name in true_names]), label_order=list(class_names))
    counts = Counter(true_names)
    save_run(run_id, sample_dataset)

    return {
        "brier_score": metrics["brierScore"],
        "brier_skill_score": metrics["brierSkillScore"],
        "confusion_matrix": metrics["confusionMatrix"],
        "expected_calibration_error": metrics["expectedCalibrationError"],
        "num_test_examples": [{"label": name, "num_examples": counts[name]} for name in names],
        "run_id": run_id,
        "samples": [{
            "confidence": predictions.classes[index, column],
            "input_data": {"file": sample_dataset.filenames[index], "data_index": index},
            "ood": predictions.ood_scores[index],
            "predicted_label": names[column],
            "true_label": true_names[index],
        } for index, column in enumerate(predictions.classes.argmax(dim=1).tolist())],
    }


def resolve_train_model(_, info, sample_filenames, new_model_name, train_model_type, hidden_sizes, activation, emb_out_dim, input_type="table", encoder=None, episodes=None, support_size=None, replace=False):
    if train_model_type not in TRAINING_DEFAULTS:
        raise ValueError(f"Given train_model_type '{train_model_type}' is not valid. Use 'EquineProtonet' or 'EquineGP'.")
    if episodes is None: episodes = TRAINING_DEFAULTS[train_model_type]["episodes"]
    if episodes < 1:
        raise ValueError(f"The number of episodes is {episodes}. Give at least 1, or none for the default.")
    minimums = TRAINING_MINIMUMS[train_model_type]
    if support_size is not None and support_size < minimums["support_size"]:
        raise ValueError(f"The support size (supportSize) is {support_size}. Give at least {minimums['support_size']} for an {train_model_type}, or none for the default.")
    if emb_out_dim != 0 and emb_out_dim < minimums["emb_out_dim"]:
        raise ValueError(f"The embedding output dimension (embOutDim) is {emb_out_dim}. Give at least {minimums['emb_out_dim']} for an {train_model_type}, or 0 for automatic.")
    if len(hidden_sizes) > MAX_HIDDEN_LAYERS or any(size < 1 for size in hidden_sizes):
        raise ValueError(f"The hidden layer sizes (hiddenSizes) must be at most {MAX_HIDDEN_LAYERS} whole numbers above 0, such as 64, 64.")
    with refusals_about("activation"):
        eq.MLP(1, [1], 1, activation)
    with refusals_about("newModelName"):
        if new_model_name.strip() == "":
            raise ValueError("The new model has no name. Give it one.")
        save_path = get_file_path(SERVER_CONFIG.MODEL_FOLDER_PATH, new_model_name + SERVER_CONFIG.MODEL_EXT)

    if input_type != "table":
        with refusals_about("encoder"):
            folder = get_encoder_folder(encoder)
        with refusals_about("sampleFilenames"):
            files = [(get_upload_path(name), name) for name in sample_filenames]
        return {
            "success": True,
            "warnings": train_under_name(
                save_path, replace, train_on_media, train_model_type, input_type, files, folder, emb_out_dim or ENCODER_EMB_OUT_DIM, episodes, support_size,
            ),
        }

    with refusals_about("sampleFilenames"):
        sample_dataset, labels = combine_data_files(sample_filenames, is_train=True)
        X, = sample_dataset.dataset.tensors
        if X.dim() != 2:
            raise ValueError(f"The training data has shape {tuple(X.shape)}. Upload one row of features for each example.")
        Y, label_names = index_classes(labels)
        if len(label_names) < 2:
            raise ValueError(f"All the training data has the label {label_names[0]}. Upload examples of at least 2 classes.")

    if emb_out_dim == 0: emb_out_dim = max(len(label_names), 3)
    return {
        "success": True,
        "warnings": train_under_name(
            save_path, replace, train_on_table, train_model_type, X.detach().to(torch.float32).numpy(), Y.numpy(), label_names,
            sample_dataset.filenames, hidden_sizes, activation, emb_out_dim, episodes, support_size, sample_dataset.column_headers,
        ),
    }


def train_under_name(save_path, replace, train, *args):
    """Run a training that saves its model at save_path, and keep the name for it until it ends. A name that has a model is
    refused unless replace is true."""
    name = os.path.basename(save_path)
    with models_lock:
        if fold(name) in names_in_training:
            with refusals_about("newModelName"):
                raise ValueError(f"The server is training another model named '{name}' now. Choose another name.")
        if not replace and os.path.isfile(save_path):
            with refusals_about("replace"):
                raise ValueError(f"The server already has a model named '{name}'. Choose another name, or set replace to true to replace that model.")
        names_in_training.add(fold(name))
    try:
        return run_in_training_process(train, save_path, *args)
    finally:
        names_in_training.remove(fold(name))


@contextmanager
def refusals_about(argument, explain=str):
    """Explain a ValueError and add the argument of the request that it is about to the response, unless it has one."""
    try:
        yield
    except ValueError as error:
        if hasattr(error, "extensions"):
            raise
        refusal = ValueError(explain(str(error)))
        refusal.extensions = {"argument": argument}
        raise refusal from error


def train_on_table(save_path, model_type, X, Y, label_names, filenames, hidden_sizes, activation, emb_out_dim, episodes, support_size, feature_names):
    """Train a model whose embedding network is an equine.MLP on rows of numbers. See train_model."""
    def new_network():
        with refusals_about("hiddenSizes", explain_network_refusal):
            return eq.MLP(X.shape[1], hidden_sizes, emb_out_dim, activation)

    return train_model(save_path, model_type, torch.from_numpy(X), torch.from_numpy(Y), label_names, filenames, new_network, emb_out_dim, episodes, support_size, feature_names)


def train_on_media(save_path, model_type, modality, files, encoder_folder, emb_out_dim, episodes, support_size):
    """Train a model on the output of a pretrained encoder for pictures, videos or recordings, given as pairs of the path
    and the name of an uploaded file. See train_model."""
    with refusals_about("encoder"):
        arguments, weights, reader = read_encoder(encoder_folder, modality)
    with refusals_about("sampleFilenames"):
        found, _ = list_media(files, modality)
        Y, label_names = index_classes(get_classes(found, modality))
        if len(label_names) < 2:
            raise ValueError(f"All the training data has the class {label_names[0]}. Upload examples of at least 2 classes.")
        X = read_media(found, modality, reader, arguments["shape"])
    known = {} # what the encoder made of each input, for all the networks of this training

    def new_network():
        network = TransformersEncoder(**arguments, emb_out_dim=emb_out_dim)
        network.weights.load_state_dict({to_buffer_name(name): weight for name, weight in weights.items()}, assign=True)
        network.readers.append(reader)
        network.known = known
        return network

    if model_type == "EquineProtonet" and support_size is None: # the most that the smallest class allows, up to the default
        smallest = int(Y.bincount().min())
        support_size = max(MIN_DEFAULT_SUPPORT, min(TRAINING_DEFAULTS[model_type]["support_size"], smallest - round(smallest / 5) - 1))
    return train_model(save_path, model_type, X, Y, label_names, [name for _, _, name in found], new_network, emb_out_dim, episodes, support_size)


def train_model(save_path, model_type, X, Y, label_names, filenames, new_network, emb_out_dim, episodes, support_size, feature_names=None):
    """Train a model on the examples X with the class indices Y, save it and return EQUINE's warnings about it. Its
    embedding network comes from new_network and has emb_out_dim outputs. Nothing else may run in the process meanwhile."""
    dataset = torch.utils.data.TensorDataset(X, Y)
    num_classes = len(label_names)
    held_out = torch.zeros(len(Y), dtype=torch.bool)
    if support_size is None:
        support_size = TRAINING_DEFAULTS[model_type]["support_size"]

    def train_gp(dataset, temperature=1.0):
        model = eq.EquineGP(new_network(), emb_out_dim, num_classes, init_temperature=temperature, feature_names=feature_names, label_names=label_names)
        optimizer = torch.optim.SGD(
            model.parameters(),
            lr=0.001,
            momentum=0.9,
            weight_decay=0.0001,
        )
        model.train_model(
            dataset,
            num_epochs=episodes,
            loss_fn=torch.nn.CrossEntropyLoss(),
            opt=optimizer,
            batch_size=min(64, len(dataset)),
            vis_support=True,
            support_size=support_size,
        )
        return model

    with (
        refusals_about("sampleFilenames", lambda message: explain_refusal(message, label_names)),
        warnings.catch_warnings(record=True) as caught,
    ):
        warnings.filterwarnings("always", category=UserWarning, module=re.escape(__name__))
        if model_type == "EquineProtonet":
            model = eq.EquineProtonet(new_network(), emb_out_dim, use_temperature=True, feature_names=feature_names, label_names=label_names)
            model.train_model(
                dataset,
                num_episodes=episodes,
                support_size=support_size,
                way=min(3, num_classes),
            )
        else:
            # a model that has not seen a fifth of the examples gives the temperature of the final model, which is
            # trained on all of them
            held_out = choose_a_fifth(Y)
            if held_out.any():
                trial = train_gp(torch.utils.data.TensorDataset(*dataset[~held_out]))
                trial.calibrate_temperature(*dataset[held_out])
                model = train_gp(dataset, trial.temperature.item())
            else:
                model = train_gp(dataset)

    model.save(save_path)

    for warning in caught: # show them in the server's terminal too
        warnings.showwarning(warning.message, warning.category, warning.filename, warning.lineno)
    # each warning once that has this file as its place, as those of EQUINE do
    messages = dict.fromkeys(str(warning.message) for warning in caught if warning.filename == __file__)
    rows = held_out.nonzero()[:, 0].tolist()
    return [explain_warning(message, label_names, filenames, rows) for message in messages]


def name_classes(message, label_names):
    """Replace the class indices in a message of EQUINE by the labels of the uploaded data."""
    return re.sub(r"\b([Cc]lass) (\d+)\b", lambda match: f"{match[1]} {label_names[int(match[2])]}", message)


def explain_warning(message, label_names, filenames, rows):
    """Put a warning from EQUINE's training into the terms of the uploaded data. The rows are the indices in the uploaded
    data of the examples that are set aside for calibration, if they are known."""
    def name_first(match):
        if not rows:
            return ""
        index = rows[int(match[1])]
        if filenames.count(filenames[index]) == 1: # a picture, a video or a recording
            return f" (the first is {filenames[index]})"
        number = index - filenames.index(filenames[index]) + 1
        return f" (the first is example {number} of {filenames[index]}, counting from 1)"

    message = re.sub(r" \(the first in row (\d+)\)", name_first, name_classes(message, label_names))
    message = re.sub(r"\bcalibration (examples?)\b", r"\1 set aside for calibration", message)
    message = message.replace("the temperature's fit", "the fit of the temperature")
    message = re.sub(r"\b[Tt]he temperature\b", r"\g<0> (which sets how confident the model is)", message, count=1)
    return message.replace("call calibrate_temperature with more examples, not used for training", "upload more examples and train again")


def explain_network_refusal(message):
    """Put a refusal of EQUINE's embedding network into the terms of the training form."""
    return re.sub(
        r"^This MLP would have (\S+) parameters, exceeding the MAX_PARAMETERS cap of (\d+)\.$",
        r"The embedding network would have \1 parameters, and \2 are the most that EQUINE allows. Choose smaller hidden layer sizes or a smaller embedding output dimension.",
        message,
    )


def explain_refusal(message, label_names):
    """Put a refusal from EQUINE's training into the terms of the uploaded data."""
    message = name_classes(message, label_names)
    if "NaN or infinite" in message:
        return "The training reached numbers that are too large to compute with. Give the columns a smaller scale, such as 0 to 1, and upload the data again."
    alike = re.match(r"(?:Every calibration example of|The OOD distances of) (class \S+) .*(?:same OOD distance|differ too little)", message)
    if alike:
        return f"The examples of {alike[1]} are too much alike to learn how unusual a new one is. Add rows with other values to that class."
    message = message.replace("after the calib_frac split", "after a fifth of its examples is set aside for calibration")
    remedy = "Add examples to that class or choose a smaller support size." if "training example" in message else "Add examples to that class."
    return re.sub(r"it needs at least \d+\.$", rf"\g<0> {remedy}", message)


def choose_a_fifth(labels):
    """Mark a random fifth of the examples of each class, rounded down."""
    chosen = torch.zeros(len(labels), dtype=torch.bool)
    for label in labels.unique():
        examples = torch.nonzero(labels == label)[:, 0]
        chosen[examples[torch.randperm(len(examples))[:len(examples) // 5]]] = True
    return chosen
