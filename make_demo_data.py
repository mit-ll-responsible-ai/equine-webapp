# Copyright (c) 2026 Massachusetts Institute of Technology
# SPDX-License-Identifier: MIT
# This script writes an example for the demo page: the server's answers to the dashboard about a model and sample files
import argparse
import base64
import importlib
import io
import json
import logging
import shutil
import sys
import tempfile
from pathlib import Path
from urllib.parse import quote

from werkzeug.datastructures import FileStorage

from equine_webapp.flask_server import app
from equine_webapp.utils import SERVER_CONFIG, get_sample_from_data_index, save_upload

CLIENT_FOLDER = Path(__file__).resolve().parent / "client"
server = app.test_client()


def ask(document, **variables):
    """Send the server a request of the dashboard, from client/graphql, and return the answer."""
    query = (CLIENT_FOLDER / "graphql" / f"{document}.graphql").read_text()
    response = server.post("/graphql", json={"query": query, "variables": variables}).json
    if response.get("errors"):
        raise ValueError(response["errors"][0]["message"])
    return next(iter(response["data"].values()))


def get_image(path):
    """Get an image from the server as a data URL."""
    response = server.get(f"/api/render-image/{path}")
    if response.status_code != 200:
        raise ValueError("The server cannot show the samples as images. Save them with the shape (samples, channels, height, width) and at most 4 channels.")
    return "data:image/png;base64," + base64.b64encode(response.data).decode()


def get_plot(sample, classes, model_type):
    """Get the plot that the dashboard shows of a sample and some classes."""
    vectors = [vector for entry in classes for vector in (entry["prototype"], *(example["coordinates"] for example in entry["trainingExamples"]))]
    method = "gp_radial" if model_type == "EquineGP" else "pca"
    return ask("queries/dimensionalityReduction", method=method, data=[*vectors, sample["coordinates"]], nNeighbors=5)


def get_answers(model_file, sample_files, folder):
    """Get what the dashboard shows of a model and sample files. The folder takes the server's copies of them."""
    model = model_file.name
    if model_file.suffix != SERVER_CONFIG.MODEL_EXT:
        raise ValueError(f"'{model_file}' is not a model file. Give the model first, a file whose name ends in {SERVER_CONFIG.MODEL_EXT}.")
    SERVER_CONFIG.MODEL_FOLDER_PATH = SERVER_CONFIG.UPLOAD_FOLDER_PATH = SERVER_CONFIG.RUN_FOLDER_PATH = folder
    for file in (model_file, *sample_files):
        if Path(folder, file.name).exists():
            raise ValueError(f"Two files are named '{file.name}'. Rename one of them.")
        shutil.copy(file, folder)

    run = ask("mutations/runInference", modelName=model, sampleFilenames=[file.name for file in sample_files])
    classes = ask("queries/getPrototypeSupportEmbeddings", modelName=model)
    model_type = ask("queries/modelSummary", modelName=model)["modelType"]
    plots = []
    for sample in run["samples"]:
        sample["classProbabilities"] = {entry["label"]: entry["confidence"] for entry in sample.pop("labels")}
        likeliest = sorted(classes, key=lambda entry: -sample["classProbabilities"][entry["label"]])
        plots.append([get_plot(sample, likeliest[:count], model_type) for count in (1, 2)])

    run_id, sample_count, support_count = run["runId"], len(run["samples"]), sum(len(entry["trainingExamples"]) for entry in classes)
    if get_sample_from_data_index(run_id, 0)[0].dim() > 1: # an image
        sample_inputs = [get_image(f"inference/{run_id}/{i}") for i in range(sample_count)]
        support_inputs = [get_image(f"support/{quote(model)}/{i}") for i in range(support_count)]
    else:
        sample_inputs = [ask("queries/renderInferenceFeatureData", runId=run_id, modelName=model, dataIndex=i) for i in range(sample_count)]
        support_inputs = [ask("queries/renderSupportFeatureData", modelName=model, dataIndex=i) for i in range(support_count)]
    return {"modelType": model_type, "samples": run["samples"], "classes": classes, "plots": plots, "sampleInputs": sample_inputs, "supportInputs": support_inputs}


def main(arguments=None):
    parser = argparse.ArgumentParser(description="Write an example for the demo page from a model and sample files.")
    parser.add_argument("model", type=Path, help="model file (.eq)")
    parser.add_argument("samples", type=Path, nargs="+", help="data files to analyze (.csv or .pt)")
    parser.add_argument("--name", required=True, help="name of the example on the page")
    parser.add_argument("--description", required=True, help="what the model and the samples are")
    parser.add_argument("--import", dest="module", help="module that registers the architecture of the model")
    parser.add_argument("--output", type=Path, help="file to write instead of client/demo-data/<name of the model>.json")
    options = parser.parse_args(arguments)
    output = options.output or CLIENT_FOLDER / "demo-data" / f"{options.model.stem}.json"

    logging.disable() # silence the server
    try:
        if not (options.name.strip() and options.description.strip()):
            raise ValueError("--name or --description is empty. Give both some text.")
        if options.module:
            importlib.import_module(options.module)
        with tempfile.TemporaryDirectory() as folder:
            answers = get_answers(options.model, options.samples, folder)
        output.parent.mkdir(parents=True, exist_ok=True)
        text = json.dumps({"name": options.name, "description": options.description, **answers})
        save_upload(FileStorage(io.BytesIO(text.encode()), output.name), output.parent)
    except OSError as error:
        sys.exit(f"{error.filename2 or error.filename or output}: {error.strerror}. Check the path and the free space.")
    except ImportError as error:
        sys.exit(f"{error}. Put the module of --import beside {Path(__file__).name} or on the PYTHONPATH.")
    except ValueError as error:
        sys.exit(str(error))
    print(f"Wrote {output} ({output.stat().st_size / 1e6:.2f} MB)")


if __name__ == "__main__":
    main()
