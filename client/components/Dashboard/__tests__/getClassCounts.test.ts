// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { expect, test } from 'vitest'

import getClassCounts, { countVerdict } from "../getClassCounts"
import { SAMPLE_CONDITIONS } from "@/utils/determineSampleCondition"


test("each sample counts for its most likely class, whatever its verdict", () => {
  const samples = [[0.9, 0.1], [0.4, 0.6], [0.2, 0.8]].map(([C1, C2], dataIndex) => (
    {classProbabilities: {C1, C2, C3: 0}, coordinates: [], inputData: {dataIndex}, ood: 0}
  ))
  const classCounts = getClassCounts(samples, [SAMPLE_CONDITIONS.IN_DISTRO_CONFIDENT, SAMPLE_CONDITIONS.CLASS_CONFUSION, SAMPLE_CONDITIONS.OOD])

  expect(classCounts).toEqual({
    C1: {IN_DISTRO_CONFIDENT: 1, CLASS_CONFUSION: 0, OOD: 0},
    C2: {IN_DISTRO_CONFIDENT: 0, CLASS_CONFUSION: 1, OOD: 1},
    C3: {IN_DISTRO_CONFIDENT: 0, CLASS_CONFUSION: 0, OOD: 0},
  })
  expect(countVerdict(classCounts, SAMPLE_CONDITIONS.OOD)).toBe(1)
})
