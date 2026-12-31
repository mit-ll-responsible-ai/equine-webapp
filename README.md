# EQUINE Webapp

<p align="center">
  <img width="720" src="https://raw.githubusercontent.com/mit-ll-responsible-ai/equine-webapp/main/client/public/EQUI(NE)%5E2_Full_Logo.svg">
</p>

![TypeScript](https://badgen.net/badge/-/TypeScript/blue?icon=typescript&label)
<p align="center">
  This is a web application utilizing EQUINE for neural network uncertainty quantification through a visual user interface. The webapp lets you upload your own data and train a new EQUINE model on it, or upload an EQUINE model that you already trained. The visualization dashboard also allows you to analyze your samples and view uncertainty quantification visualizations to explain model uncertainty.
</p>

<p align="center">
  The EQUINE repository is here <a href="https://github.com/mit-ll-responsible-ai/equine">https://github.com/mit-ll-responsible-ai/equine</a>
</p>

## ScatterUQ Static Demo
You can view a static demo of ScatterUQ here:

https://mit-ll-responsible-ai.github.io/equine-webapp/demo

[![ScatterUQ Out of Distribution Example](https://github.com/mit-ll-responsible-ai/equine-webapp/blob/main/client/public/ood.png?raw=true)](https://mit-ll-responsible-ai.github.io/equine-webapp/demo)

## ScatterUQ at IEEE VIS 2023
We presented ScatterUQ at IEEE VIS 2023: https://ieeexplore.ieee.org/document/10360884

Our data and analysis script can be found in this release: https://github.com/mit-ll-responsible-ai/equine-webapp/releases/tag/ScatterUQ-VIS-2023-Data


## Usage with Python and PyPI

You can install and run the equine-webapp as a command in your terminal with python. These commands create a new conda environment, activate the environment, install [equine-webapp from PyPI](https://pypi.org/project/equine-webapp/), and start the equine-webapp which will be available at `localhost:8080`. Only your own machine can reach the server. `equine-webapp --host 0.0.0.0` lets other machines on your networks reach it too. The server has no login, so all of them can then use and download its models and data.
```
conda create --name my-environment-name python=3.12
conda activate my-environment-name
pip install equine-webapp
equine-webapp
```

## Model files

The server reads the model files that EQUINE 0.2 and later save. It keeps them in the folder that this command prints:
```
python -c "from equine_webapp.utils import SERVER_CONFIG; print(SERVER_CONFIG.MODEL_FOLDER_PATH)"
```

### Converting models from EQUINE 0.1

A model file saved by EQUINE 0.1 must be converted once. Every model that an earlier equine-webapp trained is such a file. The conversion runs code from the old file, so convert only files you trust.

Only EQUINE 0.2 converts these files, and it needs torch 2.15 or earlier, because torch 2.16 no longer reads `.jit` files. Make an environment for it:
```
conda create --name convert-equine-models python=3.12
conda activate convert-equine-models
pip install equine-webapp "equine<0.3" "torch<2.16"
```

The command below converts `model.eq` in place when its `.jit` file was a `torch.nn.Sequential` of linear layers with a ReLU between each two. `sizes` holds the number of input features, the width of each hidden layer and the number of outputs:
```
python -m equine.upgrade model.eq --import equine_webapp.architectures \
    --recipe '{"builder": "webapp.sequential_mlp", "kwargs": {"sizes": [4, 16, 16, 8]}}'
```

Add `-o new_model.eq` to keep the old file. The converted file works with every torch release that equine-webapp supports. For a `.jit` file with other layers, register its architecture as shown in the next section and give the name of your module to `--import`.

### Models with your own architecture

A model file names the architecture of its embedding model, and the server must know that name. EQUINE's own architectures are known. For your own, put the class and its `@equine.embedding_architecture("my_name")` decorator in a module, for example `my_architectures.py`, and start the server from the folder that holds the module:
```
python -c "import my_architectures, equine_webapp; equine_webapp.main()"
```

## Reproducing demo site

You can reproduce the demo site by running the example EQUINE notebook https://github.com/mit-ll-responsible-ai/equine/blob/main/docs/example_notebooks/MNIST_OOD_detection.ipynb

### Adding an example to the demo page

The demo page has no server. It shows answers that `make_demo_data.py` recorded from the server's code, for a model and sample files of yours. Install the package locally and the client's node packages (see Local Development), then run from the root of the repo:
```
python make_demo_data.py model.eq samples.csv --name "My Example" --description "What the model knows and what the samples are."
cd client
npm run dev
```

The first command writes `client/demo-data/model.json`, which adds the button "My Example" to `localhost:3000/demo`. Run it again when the server's answers or the dashboard's requests change. Commit the file to publish it: everyone can then read the samples, the model's support examples and the names of the sample files.

- Train an `EquineGP` with `vis_support=True`. The training page does this itself.
- Samples that are not rows of a table are shown as images. Their pixel values must be 0 to 255.
- For a model with your own architecture, add `--import my_architectures` with the name of your module.
- Some tens of samples are enough, because every visitor downloads the whole file. 40 images of 8 x 8 pixels with an `EquineProtonet` of 5 classes and a support size of 10 take 0.14 MB. 50 table rows with an `EquineGP` of 3 classes and a support size of 12 take 2.1 MB, because its embeddings have 1024 dimensions.

## Local Development

You can also develop the webapp locally in two ways:
1. Run equine-webapp as a locally installed package with local web files
2. Run equine-webapp with local Node.js/Next.js and Python/Flask development servers

### Run equine-webapp as a locally installed package with local web files
1. Install node packages
```
cd client
npm i
```

2. Make a copy of `client/.env.example` and rename to `client/.env.local`. This new file should be git-ignored by default.

3. Build the local static web files
```
npm run build
```

4. Install the package locally from the root of the repo and run it
```
../
conda create --name equine-webapp python=3.12
conda activate equine-webapp
pip install -e .
equine-webapp
```


### Run equine-webapp with local Node.js/Next.js and Python/Flask development servers

#### Node.js/Next.js Frontend Development Server
1. Make a copy of `client/.env.example` and rename to `client/.env.local`. This new file should be git-ignored by default.

2. Install node packages and start the development server
```
cd client
npm i
npm run dev
```

##### Frontend testing
```
npm run test
```

#### Python/Flask Development Server

Create a new Anaconda environment, activate it, install the requirements, and start the dev server
```
conda create --name equine-webapp python=3.12
conda activate equine-webapp
pip install -r requirements.txt
python start_dev_server.py
```

##### Python Testing
```
pip install pytest
python -m pytest
```

## Bibliography

```
@INPROCEEDINGS{10360884,
  author={Li, Harry X. and Jorgensen, Steven and Holodnak, John and Wollaber, Allan B.},
  booktitle={2023 IEEE Visualization and Visual Analytics (VIS)}, 
  title={ScatterUQ: Interactive Uncertainty Visualizations for Multiclass Deep Learning Problems}, 
  year={2023},
  volume={},
  number={},
  pages={246-250},
  keywords={Deep learning;Dimensionality reduction;Training;Uncertainty;Visual analytics;Soft sensors;Interactive systems;Uncertainty quantification;Machine learning;Dimensionality reduction;Visualization;Explainable AI},
  doi={10.1109/VIS54172.2023.00058}}
```

## Disclaimer

DISTRIBUTION STATEMENT A. Approved for public release. Distribution is unlimited.

© 2023 MASSACHUSETTS INSTITUTE OF TECHNOLOGY

- Subject to FAR 52.227-11 – Patent Rights – Ownership by the Contractor (May 2014)
- SPDX-License-Identifier: MIT

This material is based upon work supported by the Under Secretary of Defense for Research and Engineering under Air Force Contract No. FA8702-15-D-0001. Any opinions, findings, conclusions or recommendations expressed in this material are those of the author(s) and do not necessarily reflect the views of the Under Secretary of Defense for Research and Engineering.

The software/firmware is provided to you on an As-Is basis.
