# Copyright (c) 2026 Massachusetts Institute of Technology
# SPDX-License-Identifier: MIT

import os
import io
import json
import wave

from flask import Flask, request, jsonify, send_file, send_from_directory
from flask_cors import CORS
from werkzeug.exceptions import NotFound
from ariadne.explorer import ExplorerGraphiQL
from ariadne import combine_multipart_data, graphql_sync

import torch
from torchvision.transforms import ToPILImage
from torchvision.utils import make_grid

from equine_webapp.architectures import cut_padding
from equine_webapp.training_processes import end_on_ctrl_c
from equine_webapp.utils import SERVER_CONFIG, get_sampling_rate, get_support_example_from_data_index, get_sample_from_data_index, load_model
from equine_webapp.graphql.graphql_config import schema

# Flask App Setup ################################
app = Flask(__name__)
# app.config["CORS_HEADERS"] = "Content-Type"
CORS(app)

# GraphQL Setup ##################################
explorer_html = ExplorerGraphiQL().html(None)


# Helper Functions ###############################
def start_dev_server():
    debug_mode = os.getenv('FLASK_DEBUG', 'False').lower() in ['true', '1', 't']
    end_on_ctrl_c()
    app.run(port=8080, debug=debug_mode)


# App Routes #####################################
@app.route("/graphql", methods=["GET"])
def graphql_explorer():
    # On GET request serve the GraphQL explorer.
    return explorer_html, 200

@app.route("/graphql", methods=["POST"])
def graphql_server():
    if request.content_type.startswith("multipart/form-data"):
        data = combine_multipart_data(
            json.loads(request.form.get("operations")),
            json.loads(request.form.get("map")),
            dict(request.files)
        )
    else:
        data = request.get_json()
    success, result = graphql_sync(
        schema,
        data,
        context_value=request,
        debug=app.debug
    )
    status_code = 200 if success else 400
    return jsonify(result), status_code

@app.route('/api')
def handle_api_route():
    return "This is the EQUINE webapp API. <a href='/'>Click here</a> to use the webapp. <a href='/graphql'>Click here</a> to view the GraphQL API."

@app.route("/api/render-image/inference/<run_id>/<data_index>", methods=["GET"])
def handle_render_inference_image(run_id, data_index):
    sample, _, _ = get_sample_from_data_index(run_id, data_index)
    return send_img_tensor_as_file(sample, f"{run_id}_{data_index}")

    

@app.route("/api/render-image/support/<model_name>/<data_index>", methods=["GET"])
def handle_render_support_image(model_name, data_index):
    support_example, _, _ = get_support_example_from_data_index(model_name, data_index)
    return send_img_tensor_as_file(support_example, f"{model_name}_{data_index}")

def send_img_tensor_as_file(img_tensor, filename):
    if img_tensor.dim() == 4: # the frames of a video: the one in the middle, unless the request asks for all in one image
        img_tensor = make_grid(img_tensor, nrow=4, padding=0) if request.args.get("frame") == "all" else img_tensor[len(img_tensor) // 2]
    img = ToPILImage()(img_tensor.to(torch.uint8))
    img_buf = io.BytesIO()
    img.save(img_buf, format="png")
    img_buf.seek(0)

    return send_file(img_buf, download_name=f"{filename}.png")

@app.route("/api/render-sound/inference/<run_id>/<data_index>", methods=["GET"])
def handle_render_inference_sound(run_id, data_index):
    samples, run, _ = get_sample_from_data_index(run_id, data_index)
    return send_samples_as_file(samples, run.sampling_rate, f"{run_id}_{data_index}")

@app.route("/api/render-sound/support/<model_name>/<data_index>", methods=["GET"])
def handle_render_support_sound(model_name, data_index):
    samples, _, _ = get_support_example_from_data_index(model_name, data_index)
    return send_samples_as_file(samples, get_sampling_rate(load_model(model_name)), f"{model_name}_{data_index}")

def send_samples_as_file(samples, sampling_rate, filename):
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as file:
        file.setnchannels(1)
        file.setsampwidth(2)
        file.setframerate(sampling_rate)
        file.writeframes(cut_padding(samples).numpy().astype("<i2").tobytes())
    buffer.seek(0)
    return send_file(buffer, download_name=f"{filename}.wav", mimetype="audio/wav")

@app.route("/api/models/<model_name>", methods=["GET"])
def handle_send_model(model_name):
    return send_from_directory(SERVER_CONFIG.MODEL_FOLDER_PATH, model_name, download_name=model_name)


# HTML / static routing #####################################
@app.route('/')
def index():
    return send_from_directory('client', 'index.html')

@app.route('/<path:path>')
def route_client(path):
    path = os.path.normpath(path)
    if os.path.splitext(path)[1]:
        return send_from_directory('client', path)
    try:
        return send_from_directory('client', path + ".html")
    except NotFound:
        return send_from_directory('client', '404.html'), 404
