// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { expect, test } from "vitest"

import { SAMPLE_CONDITIONS } from "../determineSampleCondition"
import { getRelevantPrototypeSupportEmbeddingsForSample } from "../getRelevantPrototypeSupportEmbeddingsForSample"

const {CLASS_CONFUSION, IN_DISTRO_CONFIDENT, OOD} = SAMPLE_CONDITIONS

test.each([
  ["EquineProtonet", IN_DISTRO_CONFIDENT, ["Coat"]],
  ["EquineProtonet", CLASS_CONFUSION, ["Coat", "Boot"]],
  ["EquineProtonet", OOD, ["Coat"]],
  ["EquineGP", IN_DISTRO_CONFIDENT, ["Coat"]],
  ["EquineGP", CLASS_CONFUSION, ["Coat", "Boot"]],
  ["EquineGP", OOD, ["Coat", "Boot"]], //its outlier score is high because it finds several classes likely
  [undefined, OOD, ["Coat"]],
])("the plot of a sample of an %s with the verdict %s shows %j", (modelType, condition, expected) => {
  const sample = {classProbabilities: {Bag: 0.2, Boot: 0.35, Coat: 0.45}, coordinates: [], inputData: {dataIndex: 0}, ood: 0.96}
  const classes = {getPrototypeSupportEmbeddings: ["Bag", "Boot", "Coat"].map(label => ({label, prototype: [], trainingExamples: []}))}
  const shown = getRelevantPrototypeSupportEmbeddingsForSample(sample, condition, classes, modelType)
  expect(shown.getPrototypeSupportEmbeddings.map(({label}) => label)).toStrictEqual(expected)
})
