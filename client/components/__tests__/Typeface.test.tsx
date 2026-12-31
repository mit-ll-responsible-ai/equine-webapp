// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { readFileSync } from "fs"
import { resolve } from "path"
import { expect, test, vi } from 'vitest'

import Typeface from "@/components/Typeface"
import { render } from "@/utils/__tests__/render"

vi.mock("next/font/local", () => ({default: ({src}: {src: string}) => ({style: {fontFamily: src}})}))

test("the typeface is a font file of this repository, beside its license", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {}) //ignore React's error about the attributes of the style element
  const page = await render(<Typeface/>)
  const path = resolve("components", page.textContent!.match(/--typeface: (.+)\.woff2/)![1])
  expect(readFileSync(`${path}.woff2`, "latin1").slice(0, 4)).toBe("wOF2")
  expect(readFileSync(`${path}-OFL.txt`, "utf8")).toContain("SIL OPEN FONT LICENSE Version 1.1")
})
