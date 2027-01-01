// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import React from "react"
import { createRoot } from "react-dom/client"
import { act } from "react-dom/test-utils"
import { afterEach, expect, test, vi } from "vitest"

import ScatterUQ from "../ScatterUQ"
import ScatterUQDataWrapper from "../ScatterUQDataWrapper"
import type { ScatterUQDataProps } from "../types"

vi.mock("@/graphql/generated", () => ({
  useDimensionalityReductionQuery: () => ({
    data: { dimensionalityReduction: {
      continuity: 1, embeddings: [[0, 0], [1, 0], [0, 1]], stress: 0, srho: 1, trustworthiness: 1,
    } },
    isLoading: false,
  }),
}))
vi.mock("@/hooks/useGetColorFromLabel", () => ({ default: () => () => "red" }))
vi.mock("../RenderInput", () => ({ default: () => null }))

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
vi.stubGlobal("ResizeObserver", class {
  observe() {}
  unobserve() {}
  disconnect() {}
})

const support = {
  coordinates: [1, 0], inputData: { dataIndex: 0 },
  labels: [{ label: "Coat", confidence: 0.4 }], ood: 0.2,
}
const sample = {
  classProbabilities: { Coat: 1 }, coordinates: [0, 1], inputData: { dataIndex: 0 }, ood: 0.5,
}
const prototypeSupportEmbeddings = {
  getPrototypeSupportEmbeddings: [{ label: "Coat", prototype: [0, 0], trainingExamples: [support] }],
}

let root: ReturnType<typeof createRoot> | undefined
afterEach(() => {
  if(root) act(() => root?.unmount())
  root = undefined
})

test("zero outlier tolerance renders a one-class sample and weights its supports by OOD", () => {
  let supportWeight: number | undefined
  const Plot = (props: ScatterUQDataProps) => {
    supportWeight = props.structuredEmbeddings.labels[0].trainingExamples[0].weight
    return <ScatterUQ {...props}/>
  }
  const container = document.createElement("div")
  root = createRoot(container)
  act(() => root?.render(
    <ScatterUQDataWrapper
      children={Plot}
      inDistributionThreshold={0}
      inputDataType="Image"
      method="gp_radial"
      modelName="model"
      processedClassesProbabilities={[{ OOD: 1 }]}
      prototypeSupportEmbeddings={prototypeSupportEmbeddings}
      runId={1}
      samples={[sample]}
      serverUrl="http://localhost:8080"
    />
  ))
  expect(supportWeight).toBeCloseTo(0.8)
  expect(container.textContent).toContain("This is an inference sample with prediction OOD")
  expect(container.textContent).toContain("This is an example from training with a true label of Coat")
})
