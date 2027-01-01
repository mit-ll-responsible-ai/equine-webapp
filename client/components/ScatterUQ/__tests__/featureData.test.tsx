// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { QueryClient } from "@tanstack/react-query"
import { expect, test, vi } from 'vitest'

import { render } from "@/utils/__tests__/render"

import RenderInput from "../RenderInput"
import ScatterUQDataWrapper from "../ScatterUQDataWrapper"

const FIRST = {modelName: "A.eq", runId: 1}

test.each([
  ["run", "getInferenceSampleTabularData", {...FIRST, runId: 2}],
  ["model", "getInferenceSampleTabularData", {...FIRST, modelName: "B.eq"}],
  ["model", "getSupportExampleTabularData", {...FIRST, modelName: "B.eq"}],
] as const)("the measurements of another %s do not show up", async (_, getter, second) => {
  let answers = 0
  vi.stubGlobal("fetch", async (_: string, {body}: {body: string}) => {
    if(body.includes("query DimensionalityReduction")) {
      return new Response(JSON.stringify({data: {dimensionalityReduction: {embeddings: [[0, 0]]}}}))
    }
    if(answers++ > 0) return new Promise(() => {}) //only the first request for measurements has an answer
    const featureData = {columnHeaders: ["mass"], featureData: [7]}
    return new Response(JSON.stringify({data: {renderInferenceFeatureData: featureData, renderSupportFeatureData: featureData}}))
  })

  const queryClient = new QueryClient()
  const show = (source: typeof FIRST) => render(
    <ScatterUQDataWrapper {...source} inputDataType="Tabular" prototypeSupportEmbeddings={{getPrototypeSupportEmbeddings: [{label: "C1", prototype: [0], trainingExamples: []}]}} serverUrl="">
      {props => <RenderInput dataIndex={0} inputDataType="Tabular" {...{[getter]: props[getter]}}/>}
    </ScatterUQDataWrapper>,
    queryClient,
  )

  const first = await show(FIRST)
  await vi.waitFor(() => expect(first.textContent).toContain('"mass": 7'))
  const other = await show(second)
  await vi.waitFor(() => expect(answers).toBe(2))
  expect(other.textContent).toBe("Loading...")
})
