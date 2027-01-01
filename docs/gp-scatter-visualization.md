# GP scatter visualization design

The dashboard uses a different local geometry for GP models than it does for
Protonet models. This is necessary because the two models do not use the
displayed points in the same way to make predictions.

## Difference from the original ScatterUQ interpretation

ScatterUQ's Protonet visualizations and the associated paper descriptions
reason about a query relative to class prototypes and support examples. For a
Protonet, that geometry is directly related to the classifier: predictions are
based on distances to class prototypes in the model's embedding space.

An `EquineGP` is different. It passes the embedding model's output through a
fixed projection and a random Fourier feature (RFF) mapping, then makes a
classification with a learned Gaussian-process head. It does not classify a
query by finding the nearest support example or class prototype. Consequently,
the fact that a GP support appears close to a query is not by itself an
explanation of the class prediction, an OOD decision, or a causal influence.

The GP plots therefore retain supports and prototypes as geometric context, but
their accompanying text avoids nearest-prototype and "middle of a class" claims.
The classification and outlier thresholds remain the explanation of why a
sample belongs to the confident, class-confusion, or OOD display condition.

## Why the GP needs a query-centered layout

Individual-sample plots first selected support/prototype points and then
projected the query and those points together with PCA. Ordinary PCA provides a
useful low-cost overview, but a two-dimensional projection need not place the
support nearest to the query at the same rank as in the GP's high-dimensional
RFF space. Two supports can also overlap after projection even when they are
well separated in the original representation.

For a one-query visualization, preserving the query's distances has clearer
priority than trying to preserve all pairwise distances equally. The GP local
layout therefore:

1. Applies seeded PCA to the query and all displayed points for a stable,
   low-cost angular initialization.
2. Computes each support/prototype radius as its Euclidean distance from the
   query in the full RFF space.
3. Places the query at the origin and keeps every point on its computed radius.
4. Optimizes the other points' angles to reduce Euclidean stress over
   support/prototype pairs.
5. Computes the displayed dimensionality-reduction metrics from the final
   coordinates.

This makes each query-to-point distance exact, up to floating-point precision,
while using the points' angles to approximate the remaining structure.

The initializer is the same PCA family used by the earlier local plots. The
new behavior is not a different source geometry: it starts from PCA, then
radializes the result and improves the angles.

## Why PCA rather than MDS, UMAP, or t-SNE

The research comparison also considered MDS, local UMAP, and t-SNE. MDS
provided a modest improvement in some aggregate distance and overlap metrics
after angular optimization, but PCA was faster and the difference was small
relative to the examples and variation across GP models and queries.

UMAP and t-SNE offered no compelling advantage for this constrained radial
task. Both are more expensive per query and introduce additional stochastic,
neighborhood, and hyperparameter choices. The layout selected PCA as the
deterministic, computationally inexpensive initializer rather than claiming it
is a universally best dimensionality-reduction method.

## Important limitations

- Query-to-point radii are preserved; distances and directions between other
  points are approximate.
- There is no exact two-dimensional representation of all relationships in the
  RFF space.
- Angular optimization can be underdetermined, especially for duplicate,
  collinear, or otherwise degenerate inputs. The implementation handles these
  cases deterministically or reports an optimization failure.
- The optimization stops after 150 iterations at the latest. The plot then uses
  the angles found so far. The distances from the query are exact in any case.
- Adding, removing, or replacing displayed classes can change the optimized
  orientation. The layout should be compared after a slider transition with
  this in mind.
- A nearby support or prototype is not a nearest-neighbor explanation of a GP
  prediction.
- This local layout is not an OOD calibration metric and does not replace the
  GP's predictive uncertainty or the dashboard's selected thresholds.

## Unchanged visualizations

Protonet individual-sample plots continue to use the existing PCA layout and
prototype-oriented explanation. The dashboard's global scatterplot continues
to use UMAP. The GP-specific geometry applies only to one-query local plots.
