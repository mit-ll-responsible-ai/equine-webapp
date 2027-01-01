// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { act } from "react-dom/test-utils"
import { expect, test, vi } from 'vitest'

import { setResults } from "@/redux/inferenceSettings"
import store from "@/redux/store"
import { render } from "@/utils/__tests__/render"

import Dashboard from "../Dashboard"

const drawPlot = vi.fn(() => null)
vi.mock("@/components/ScatterUQ/ScatterUQ", () => ({default: () => drawPlot()}))

test("a click in the table does not draw the global scatterplot again", async () => {
  vi.stubGlobal("fetch", async (_: string, {body}: {body: string}) => {
    const {query, variables} = JSON.parse(body)
    return new Response(JSON.stringify({data: query.includes("GetPrototypeSupportEmbeddings") ? {getPrototypeSupportEmbeddings: [{label: "Boot", prototype: [0], trainingExamples: []}]}
      : query.includes("ModelSummary") ? {modelSummary: {modelType: "EquineGP"}}
      : {dimensionalityReduction: {embeddings: variables.data.map(() => [0, 0])}}
    }))
  })
  const samples = Array.from({length: 60}, (_, dataIndex) => ({classProbabilities: {Boot: 1}, coordinates: [dataIndex], inputData: {dataIndex}, ood: dataIndex/60}))
  store.dispatch(setResults({inputDataType: "Tabular", modelName: "m.eq", runId: 1, samples, serverUrl: ""}))
  const page = await render(<Dashboard/>)
  await vi.waitFor(() => expect(page.querySelector("table[aria-labelledby]")).not.toBeNull())
  const click = (text: string) => act(async () => Array.from(page.querySelectorAll("button")).find(b => b.textContent?.trim().startsWith(text))!.click())

  await click("Draw Global Scatterplot")
  await vi.waitFor(() => expect(drawPlot).toHaveBeenCalled())
  drawPlot.mockClear()
  for(const text of ["Outlier score", "Outlier score", "Confidence", "Show 10 more"]) await click(text)
  expect(page.querySelectorAll("table[aria-labelledby] tbody tr").length).toBe(60)
  expect(drawPlot).not.toHaveBeenCalled()
})
