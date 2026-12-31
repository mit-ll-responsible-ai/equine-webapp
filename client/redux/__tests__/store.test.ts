// @vitest-environment node
// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { expect, test, vi } from 'vitest'

test("the store loads outside of a browser, as in the build, without an error", async () => {
  const logError = vi.spyOn(console, "error")
  await import("../store")
  expect(logError).not.toHaveBeenCalled()
})
