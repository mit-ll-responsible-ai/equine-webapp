// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
/**
 * @param modelType the type of the model from its summary, undefined if it is not known
 * @returns         what it means that the outlier score of a sample reaches the tolerance
 */
export default function getOutlierMeaning(modelType?: string) {
  if(modelType === "EquineProtonet") return "Such a sample is unfamiliar to the model, which the ScatterUQ paper calls out of distribution (OOD). The model can be confident about it and still be wrong."
  if(modelType === "EquineGP") return "The model spreads its confidence over the classes. This does not say that the sample is unlike the training data."
  return ""
}
