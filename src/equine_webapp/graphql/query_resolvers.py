# Copyright (c) 2026 Massachusetts Institute of Technology
# SPDX-License-Identifier: MIT
from zadu import zadu


# dimensionality reduction
import numpy as np
from sklearn.manifold import MDS, TSNE
from sklearn.decomposition import PCA
import umap

from equine_webapp.graphql.radial_layout import radial_pca_layout

import os
from collections import Counter

from equine_webapp.encoders import list_encoders
from equine_webapp.media import get_classes, list_media
from equine_webapp.utils import SERVER_CONFIG, get_support_example_from_data_index, get_sample_from_data_index, get_class_names, get_model_path, get_upload_path, index_classes, load_model

def resolve_available_models(_, info):
    model_folder = SERVER_CONFIG.MODEL_FOLDER_PATH
    model_files = sorted([x for x in os.listdir(model_folder) if x.endswith(SERVER_CONFIG.MODEL_EXT)])

    request_data = []
    for file_name in model_files:
        model_path = os.path.join(model_folder, file_name)
        last_mod_time = os.path.getmtime(model_path)
        request_data.append({"name": file_name, "last_modified" : last_mod_time})
    return request_data

def resolve_encoders(_, info):
    return [{"name": name, "title": title, "input_types": modalities} for name, title, modalities in list_encoders()]

def resolve_describe_media(_, info, input_type, filenames):
    found, others = list_media([(get_upload_path(name), name) for name in filenames], input_type)
    counts = Counter(get_classes(found, input_type))
    return {
        "classes": [{"label": label, "num_examples": counts[label]} for label in index_classes(counts)[1]],
        "num_other_files": others,
    }

def resolve_model_summary(_, info, model_name):
    model = load_model(model_name)
    class_names = get_class_names(model)
    return {
        "date_trained": model.train_summary["dateTrained"],
        "input_type": getattr(model.embedding_model, "modality", None),
        "last_modified": os.path.getmtime(get_model_path(model_name)),
        "model_type": model.train_summary["modelType"],
        "num_train_examples": [{
            "label": class_names.get(int(count["label"]), str(count["label"])),
            "num_examples": count["numExamples"],
        } for count in model.train_summary["numTrainExamples"]],
    }

def resolve_get_protonet_support_embeddings(_, info, model_name):
    model = load_model(model_name)
    support_examples = model.get_support()
    prototypes = model.get_prototypes()
    
    # initialize the data index counter for the support examples
    # the client will use this counter to request the input data for this support example
    dataIndex = 0

    # get the string names of the labels that the model was trained on
    class_names = get_class_names(model)

    # this list will hold all the prototype and support example embedding data for all labels
    embedding_data = []

    # loop over all labels; the prototypes are in the same order
    for label, prototype in zip(support_examples.keys(), prototypes):
        prototype_and_support_data = {
            "label": class_names[label], # get the label name
            "prototype": prototype, # get the prototype
            "training_examples": [] # initialize a list for the support examples
        }

        # run inference on all the support examples to get the embedding data
        support_example_predictions = model.predict(support_examples[label])
        
        # loop over all the support examples
        for support_idx in range(len(support_example_predictions.embeddings)):
            # append this support example embedding data to the trainingExamples list
            prototype_and_support_data["training_examples"].append({
                # get the embedding coordinates for this support example
                "coordinates": support_example_predictions.embeddings[support_idx],
                "input_data": { "data_index": dataIndex, },
                # get all the class confidence predictions for this support example
                "labels": [{
                    "label": class_name,
                    "confidence": d,
                } for class_name,d in zip(class_names.values(), support_example_predictions.classes[support_idx])],
                # get the OOD score for this support example
                "ood": support_example_predictions.ood_scores[support_idx]
            })
            dataIndex += 1 # increment the data index counter

        embedding_data.append(prototype_and_support_data)

    return embedding_data

def resolve_dimensionality_reduction(_, info, method, data, n_neighbors, random_state=42):
    high_dimensions = len(data[0])
    num_samples = len(data)

    data = np.array(data).astype(float)
    if method == "gp_radial":
        technique = None
        embeddings = radial_pca_layout(data, random_state=random_state)
    elif method == "pca":
        # ideally we want to get up to 5 scree values
        # but that is not possible if the number of dimensions or samples is less than 5
        technique = PCA(n_components=min(high_dimensions, num_samples, 5)) # we have more than 2 components so we can get the scree values
    elif method == "tsne":
        technique = TSNE(n_components=2, perplexity=5, random_state=random_state)
    elif method == "mds":
        technique = MDS(n_components=2, normalized_stress=True, metric_mds=False, random_state=random_state)
    else:
        technique = umap.UMAP(densmap=True, n_neighbors=min(high_dimensions, num_samples, n_neighbors), random_state=random_state, n_jobs=1) #densmap=True,
    if technique is not None:
        embeddings = technique.fit_transform(data)

    scree = None
    if isinstance(technique, PCA):
        scree = np.nan_to_num(technique.explained_variance_ratio_).tolist() # equal points have no variance to share
        embeddings = embeddings[:,0:2] # slice off dimensions 3+ that we don't need

    distinct = np.unique(data, axis=0, return_index=True)[1] # one of each group of equal points: the metrics expect a point to be its own nearest neighbor
    num_compared = min(n_neighbors, (len(distinct) - 1) // 2) # the metrics are defined for fewer neighbors than half of the points
    if num_compared == 0: # up to two distinct points have no order of neighbors that a plot can change
        continuity, trustworthiness, stress, srho = 1, 1, 0, 1
    else:
        zadu_obj = zadu.ZADU([
            { "id": "tnc", "params": {"k": num_compared} },
            { "id": "stress" },
            { "id": "srho" }
        ], data[distinct])
        scores = zadu_obj.measure(embeddings[distinct])

        trustworthiness = scores[0]["trustworthiness"]
        continuity = scores[0]["continuity"]
        stress = scores[1]["stress"]
        srho = scores[2]["spearman_rho"]

    return {
        "continuity": continuity,
        "embeddings": embeddings,
        "stress": stress,
        "scree": scree,
        "srho": srho,
        "trustworthiness": trustworthiness,
    }

def resolve_render_inference_feature_data(_, info, run_id, model_name, data_index):
    featureData, _, feature_names = get_sample_from_data_index(run_id, data_index, model_name=model_name)
    columnHeaders = feature_names if feature_names is not None else list(range(len(featureData)))
    assert len(featureData) == len(columnHeaders)
    
    return {"feature_data": featureData, "column_headers": columnHeaders}

def resolve_render_support_feature_data(_, info, model_name, data_index):
    support_example, _, feature_names = get_support_example_from_data_index(model_name, data_index)
    feature_data = support_example.tolist()
    column_headers = feature_names if feature_names is not None else list(range(len(feature_data)))
    assert len(feature_data) == len(column_headers)
    
    return {"feature_data": feature_data, "column_headers": column_headers}
