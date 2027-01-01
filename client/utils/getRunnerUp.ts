// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import type { SampleType } from "@/redux/inferenceSettings"

/** @returns the class that the model gives the second highest confidence, undefined if it knows only one */
export default function getRunnerUp({classProbabilities}: SampleType): string | undefined {
  return Object.keys(classProbabilities).sort((a, b) => classProbabilities[b] - classProbabilities[a])[1]
}
