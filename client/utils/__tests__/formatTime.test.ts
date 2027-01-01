// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { expect, test } from 'vitest'

import formatTime from "../formatTime"

test.each([
  [0, "0 seconds"], [1, "1 second"], [1000, "1 second"], [1001, "2 seconds"],
  [59000, "59 seconds"], [59001, "1m 0s"], [60000, "1m 0s"], [60001, "1m 1s"], [125000, "2m 5s"],
])("%i milliseconds are %s", (milliseconds, text) => {
  expect(formatTime(milliseconds)).toBe(text)
})
