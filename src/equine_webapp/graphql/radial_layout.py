# Copyright (c) 2026 Massachusetts Institute of Technology
# SPDX-License-Identifier: MIT

import numpy as np
from scipy.optimize import minimize
from sklearn.decomposition import PCA
from sklearn.metrics import pairwise_distances


def radial_pca_layout(data, random_state=42):
    """Keep distances to the last point fixed while improving other distances."""
    points = np.asarray(data, dtype=float)
    if points.ndim != 2 or len(points) < 2 or points.shape[1] == 0:
        raise ValueError("A radial layout needs a query and at least one nonempty point.")
    if not np.isfinite(points).all():
        raise ValueError("A radial layout requires finite coordinates.")
    if np.all(points == points[-1]):
        return np.zeros((len(points), 2))

    projected = PCA(
        n_components=min(5, *points.shape), random_state=random_state
    ).fit_transform(points)[:, :2]
    if projected.shape[1] == 1:
        projected = np.column_stack((projected, np.zeros(len(projected))))

    offsets = projected[:-1] - projected[-1]
    radii = np.linalg.norm(points[:-1] - points[-1], axis=1)
    angles = np.arctan2(offsets[:, 1], offsets[:, 0])
    collapsed = (np.linalg.norm(offsets, axis=1) <= 1e-12) & (radii > 1e-12)
    if collapsed.any():
        _, groups = np.unique(points[:-1], axis=0, return_inverse=True)
        angles[collapsed] = 2 * np.pi * groups[collapsed] / (groups.max() + 1)
    angles -= angles[0]

    distances = pairwise_distances(points[:-1])
    upper = np.triu_indices(len(radii), 1)
    denominator = np.square(distances[upper]).sum()
    if not np.isfinite(radii).all() or not np.isfinite(denominator):
        raise ValueError("Radial layout distances exceed the supported numerical range.")

    def coordinates(values):
        return np.column_stack((radii * np.cos(values), radii * np.sin(values)))

    if denominator == 0:
        return np.vstack((coordinates(angles), [0, 0]))

    def objective(free_angles):
        xy = coordinates(np.r_[0.0, free_angles])
        derivative = np.column_stack((-xy[:, 1], xy[:, 0]))
        delta = xy[:, None, :] - xy[None, :, :]
        lengths = np.linalg.norm(delta, axis=2)
        residual = lengths - distances
        value = np.square(residual[upper]).sum() / denominator
        factor = 2 * residual / np.maximum(lengths, 1e-14)
        gradient = np.sum(factor * np.einsum("ijk,ik->ij", delta, derivative), axis=1) / denominator
        return float(value), gradient[1:]

    initial_value, _ = objective(angles[1:])
    result = minimize(
        objective, angles[1:], jac=True, method="L-BFGS-B",
        options={"maxiter": 150, "ftol": 1e-10},
    )
    if not result.success or not np.isfinite(result.fun) or not np.isfinite(result.x).all():
        raise RuntimeError(f"GP radial layout optimization failed: {result.message}")
    if result.fun > initial_value + 1e-12:
        raise RuntimeError("GP radial layout optimization increased its objective.")
    return np.vstack((coordinates(np.r_[0.0, result.x]), [0, 0]))
