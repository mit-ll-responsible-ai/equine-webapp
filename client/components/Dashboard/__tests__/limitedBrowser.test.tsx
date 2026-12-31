// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { act } from "react-dom/test-utils"
import { beforeEach, expect, test, vi } from 'vitest'

import UiSettingsWrapper from "@/components/UiSettingsWrapper"
import { Results, setKept, setResults } from "@/redux/inferenceSettings"
import store from "@/redux/store"
import fakeIndexedDB from "@/utils/__tests__/fakeIndexedDB"
import { render } from "@/utils/__tests__/render"
import { keepResults, loadResults, removeResults } from "@/utils/keptResults"

const RESULTS: Results = {inputDataType: "Tabular", modelName: "m.eq", runId: 7, samples: [{classProbabilities: {Boot: 1}, coordinates: [0], inputData: {dataIndex: 0}, ood: 0}], serverUrl: "http://server:1"}

let browser: ReturnType<typeof fakeIndexedDB>
beforeEach(() => { browser = fakeIndexedDB() })

test.each([
  ["has no BroadcastChannel", undefined],
  ["refuses to open one", class { constructor() { throw new DOMException("Access is denied.", "SecurityError") } }],
])("a browser that %s keeps and removes results, and the pages work", async (_, BroadcastChannel) => {
  vi.stubGlobal("BroadcastChannel", BroadcastChannel)
  const page = await render(<UiSettingsWrapper>{[<p key="page">The page</p>]}</UiSettingsWrapper>)
  expect(await keepResults(RESULTS)).toStrictEqual({isKept: true, notice: ""})
  await act(async () => {
    store.dispatch(setResults(RESULTS))
    store.dispatch(setKept({isKept: true, notice: ""}))
  })
  expect(page.textContent).toBe("The page")
  expect(await removeResults()).toMatchObject({isRemoved: true})
  expect(browser.values.size).toBe(0)
})

test("a browser that blocks only the session storage keeps the results", async () => {
  const storage = vi.spyOn(window, "sessionStorage", "get").mockImplementation(() => { throw new DOMException("Access is denied.", "SecurityError") })
  expect(await keepResults(RESULTS)).toStrictEqual({isKept: true, notice: ""})
  expect(await loadResults()).toStrictEqual({notice: "", results: RESULTS})
  expect(await removeResults()).toMatchObject({isRemoved: true})
  storage.mockRestore()
})
