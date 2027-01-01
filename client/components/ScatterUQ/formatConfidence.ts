// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
export default function formatConfidence(n:number, toFixedValue:number=2) {
  const toFixed = n.toFixed(toFixedValue)
  if(toFixed === "0.00") {
    return n.toExponential(1)
  }
  return toFixed
}
