# Copyright (c) 2026 Massachusetts Institute of Technology
# SPDX-License-Identifier: MIT
import equine as eq
import torch


@eq.embedding_architecture("webapp.sequential_mlp")
class SequentialMLP(torch.nn.Sequential):
    """
    Linear layers with a ReLU between each two, numbered 0, 2, 4 and so on as in a plain
    torch.nn.Sequential. sizes holds the number of input features, the width of each hidden
    layer and the number of outputs.
    """
    def __init__(self, sizes: list[int]):
        layers = []
        for i in range(len(sizes) - 1):
            layers.append(torch.nn.Linear(sizes[i], sizes[i + 1]))
            if i < len(sizes) - 2:
                layers.append(torch.nn.ReLU())
        super().__init__(*layers)
