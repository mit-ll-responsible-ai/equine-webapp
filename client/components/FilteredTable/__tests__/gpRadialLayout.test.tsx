// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import React from "react"
import { createRoot } from "react-dom/client"
import { act } from "react-dom/test-utils"
import { afterEach, expect, test, vi } from "vitest"

import FilteredTable from "../FilteredTable"
import { SAMPLE_CONDITIONS } from "@/utils/determineSampleCondition"
import type { PlotDataForSample } from "@/utils/getPlotDataForSample"

const query = vi.hoisted(() => ({ modelType: "EquineGP", error: null as Error | null }))

vi.mock("@/redux/reduxHooks", () => ({
  useAppSelector: (selector: (state: object) => unknown) => selector({
    inferenceSettings: { modelName: "model", inputDataType: "Tabular", runId: 1 },
    uiSettings: { serverUrl: "http://localhost:8080" },
  }),
}))
vi.mock("@/graphql/generated", () => ({
  useModelSummaryQuery: () => ({
    data: query.error ? undefined : { modelSummary: { modelType: query.modelType } },
    error: query.error,
    isLoading: false,
  }),
}))
vi.mock("@/components/ScatterUQ/ScatterUQDataWrapper", () => ({
  default: ({ method }: { method: string }) => <div data-method={method}/>,
}))
vi.mock("@/components/ScatterUQ/ScatterUQ", () => ({ default: () => null }))

const labels = [{ label: "Coat", prototype: [1, 2], trainingExamples: [] }]
const plot: PlotDataForSample = {
  getPrototypeSupportEmbeddings: { getPrototypeSupportEmbeddings: labels },
  labelsSortedByProbability: labels,
  processedClassProbabilities: { Coat: 1 },
  sample: {
    classProbabilities: { Coat: 1 }, coordinates: [1, 2], inputData: { dataIndex: 0 }, ood: 0,
  },
  sampleCondition: SAMPLE_CONDITIONS.IN_DISTRO_CONFIDENT,
}

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
let root: ReturnType<typeof createRoot> | undefined
afterEach(() => {
  if(root) act(() => root?.unmount())
  root = undefined
  query.error = null
})

function renderTable() {
  const container = document.createElement("div")
  root = createRoot(container)
  act(() => root?.render(
    <FilteredTable downloadFilteredData={() => {}} inDistributionThreshold={95} plotDataForSamples={[plot]}/>
  ))
  return container
}

test("GP sample plots use the query-centered radial layout", () => {
  query.modelType = "EquineGP"
  const container = renderTable()
  expect(container.querySelector('input[type="checkbox"]')).toBeNull()
  expect(container.querySelector("[data-method]")?.getAttribute("data-method")).toBe("gp_radial")
  expect(container.textContent).toContain("Distances between supports are approximate")
  expect(container.textContent).not.toContain("because it is closest")
})

test("Protonet sample plots keep the existing PCA and explanation", () => {
  query.modelType = "EquineProtonet"
  const container = renderTable()
  expect(container.querySelector('input[type="checkbox"]')).toBeNull()
  expect(container.querySelector("[data-method]")?.getAttribute("data-method")).toBe("pca")
  expect(container.textContent).toContain("because it is closest")
})

test("a model-type lookup failure does not silently select PCA", () => {
  query.error = new Error("model summary unavailable")
  const container = renderTable()
  expect(container.textContent).toContain("model summary unavailable")
  expect(container.querySelector("[data-method]")).toBeNull()
})
