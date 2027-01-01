// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
/** @returns what the pages call the average of the training examples of a class, which only an EquineProtonet compares samples with */
export default function getClassAverageName(modelType?: string) {
  return modelType === "EquineProtonet" ? "prototype" : "class average"
}
