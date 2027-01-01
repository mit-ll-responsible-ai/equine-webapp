// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import type { SampleType } from "@/redux/inferenceSettings"

/** @returns the class that the model gives the highest confidence */
export default function getMostLikelyClass({classProbabilities}: SampleType) {
  const labels = Object.keys(classProbabilities)
  return labels.reduce((best, label) => classProbabilities[label] > classProbabilities[best] ? label : best, labels[0])
}
