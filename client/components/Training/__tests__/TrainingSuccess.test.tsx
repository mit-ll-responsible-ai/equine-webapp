// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { expect, test, vi } from 'vitest'

import { render } from "@/utils/__tests__/render"

import TrainingSuccess from "../TrainingSuccess"

test("the links and the download name the trained model", async () => {
  const fetched = vi.fn<(url: string) => Promise<Response>>(async () => new Response())
  vi.stubGlobal("fetch", fetched)
  URL.createObjectURL = () => ""
  const page = await render(<TrainingSuccess milliseconds={1000} modelName="A&B #2 50%" trainAnother={() => {}} warnings={[]}/>)

  const [analyze, summary] = Array.from(page.querySelectorAll("a")).map(a => new URL(a.href))
  expect([analyze.pathname, analyze.searchParams.get("modelName")]).toStrictEqual(["/", "A&B #2 50%.eq"])
  expect([summary.pathname, summary.searchParams.get("modelName")]).toStrictEqual(["/model-summary-page", "A&B #2 50%.eq"])

  Array.from(page.querySelectorAll("button")).find(b => b.textContent?.includes("Download"))?.click()
  expect(decodeURIComponent(new URL(fetched.mock.calls[0][0]).pathname)).toBe("/api/models/A&B #2 50%.eq")
})

test.each([0, 2])("the title has the focus, and %i remarks raise no alarm", async (count) => {
  const warnings = ["The temperature stays at 1.", "1 of 80 examples are left out."].slice(0, count)
  const page = await render(<TrainingSuccess milliseconds={1000} modelName="A" trainAnother={() => {}} warnings={warnings}/>)
  expect(document.activeElement).toBe(page.querySelector("h3"))
  expect(page.querySelectorAll("section").length).toBe(count ? 1 : 0)
  expect(Array.from(page.querySelectorAll("section li")).map(li => li.textContent)).toStrictEqual(warnings)
  expect(page.querySelector("[role=alert]")).toBe(null)
})
