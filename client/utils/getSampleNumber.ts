// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import type { SampleType } from "@/redux/inferenceSettings"

/** @returns the place of the sample in the files that were analyzed, from 1 */
export default function getSampleNumber({inputData}: SampleType) {
  return inputData.dataIndex + 1
}
