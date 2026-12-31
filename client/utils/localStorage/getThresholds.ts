// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import getLocalStorageItem from "./getLocalStorageItem"

/** @returns the thresholds of the verdicts in percent, as the user chose them on the dashboard, or the defaults */
export default function getThresholds(): {classConfidenceThreshold: number, inDistributionThreshold: number} {
  return {
    classConfidenceThreshold: getLocalStorageItem("confidenceThreshold", 70),
    inDistributionThreshold: getLocalStorageItem("inDistributionThreshold", 95),
  }
}
