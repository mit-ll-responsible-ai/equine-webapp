// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { expect, test } from 'vitest'

import determineSampleCondition from "../determineSampleCondition"

test.each([
  ["reaches the class threshold", 0.7, 0.2, 70, 95, "IN_DISTRO_CONFIDENT"],
  ["is below the class threshold", 0.69, 0.2, 70, 95, "CLASS_CONFUSION"],
  ["reaches the outlier tolerance", 0.9, 0.95, 70, 95, "OOD"],
  ["is below both thresholds", 0.6, 0.94, 70, 95, "CLASS_CONFUSION"],
  ["is below the class threshold and reaches the tolerance", 0.6, 0.95, 70, 95, "OOD"],
  ["has a class threshold of 0", 0.6, 0.2, 0, 95, "IN_DISTRO_CONFIDENT"],
  ["has a class threshold of 100", 1, 0.2, 100, 95, "CLASS_CONFUSION"],
  ["has an outlier tolerance of 100", 0.9, 1, 70, 100, "IN_DISTRO_CONFIDENT"],
])("a sample that %s", (_, confidence, ood, classConfidenceThreshold, inDistributionThreshold, condition) => {
  const sample = {classProbabilities: {OOD: 1 - confidence, CLASS_CONFUSION: confidence}, coordinates: [], inputData: {dataIndex: 0}, ood}
  expect(determineSampleCondition(sample, classConfidenceThreshold, inDistributionThreshold)).toBe(condition)
})
