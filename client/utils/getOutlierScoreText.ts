// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
/**
 * @param modelType the type of the model from its summary, undefined if it is not known
 * @returns         what the outlier score of a model of this type means
 */
export default function getOutlierScoreText(modelType?: string) {
  switch(modelType) {
    case "EquineProtonet":
      return "The outlier score compares a sample with examples of its predicted class that were kept out of training. It looks at how much closer each of them is to that class than to the middle of all classes. At 95%, the sample fits its class worse than about 95% of these examples."
    case "EquineGP":
      return "The outlier score says how evenly the model spreads its confidence over the classes: 0% if it is sure of one class, 100% if all classes are equally likely. It is not a distance from the training data. If the model is confident about a sample, the score is low, even if the sample is unlike the training data."
    default:
      return "The outlier score says how unusual a sample is for the model, from 0% to 100%."
  }
}

/** @returns the name of an axis for the outlier score of a model of this type */
export function getOutlierAxisName(modelType?: string) {
  switch(modelType) {
    case "EquineProtonet":
      return "Outlier score: the sample fits its class worse than this share of the examples kept out of training"
    case "EquineGP":
      return "Outlier score: how evenly the model spreads its confidence over the classes"
    default:
      return "Outlier score: how unusual a sample is for the model"
  }
}
