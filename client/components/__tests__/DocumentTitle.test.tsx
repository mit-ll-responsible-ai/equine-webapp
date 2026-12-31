// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { useState } from "react"
import { act } from "react-dom/test-utils"
import { expect, test } from 'vitest'

import DocumentTitle from "@/components/DocumentTitle"
import { render } from "@/utils/__tests__/render"

function Page() {
  const [title, setTitle] = useState("First")
  const [, render] = useState({})
  return <><DocumentTitle title={title}/><button onClick={() => setTitle("Second")}/><button onClick={() => render({})}/></>
}

test("the title follows its element, and replaces the title of _app.tsx at each render", async () => {
  const [change, renderAgain] = Array.from((await render(<Page/>)).querySelectorAll("button"))
  expect(document.title).toBe("EQUI(NE)² - First")
  await act(async () => change.click())
  expect(document.title).toBe("EQUI(NE)² - Second")
  document.title = "EQUINE Webapp"
  await act(async () => renderAgain.click())
  expect(document.title).toBe("EQUI(NE)² - Second")
})
