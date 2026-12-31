// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { act } from "react-dom/test-utils"
import { QueryClient } from "@tanstack/react-query"
import { beforeEach, expect, test, vi } from 'vitest'

import DownloadPage from "@/components/DownloadPage/DownloadPage"
import SettingsForm from "@/components/Landing/SettingsForm/SettingsForm"
import ModelSummaryEmptyPage from "@/components/ModelSummaryPage/ModelSummaryEmptyPage"
import ModelSummaryPage from "@/components/ModelSummaryPage/ModelSummaryPage"
import ScatterUQDataWrapper from "@/components/ScatterUQ/ScatterUQDataWrapper"
import Training from "@/components/Training/Training"
import { setResults } from "@/redux/inferenceSettings"
import store from "@/redux/store"
import { change, render } from "@/utils/__tests__/render"

const NAME = "A&B #2 50%.eq"
const SAMPLE = {classProbabilities: {}, coordinates: [], inputData: {dataIndex: 0}, ood: 0}

const router = {push: vi.fn(), query: {}}
vi.mock("next/router", () => ({useRouter: () => router}))

const ANSWERS: {[operation: string]: object} = {
  DimensionalityReduction: {dimensionalityReduction: {embeddings: [[0, 0]]}},
  StartTraining: {startTraining: {success: true, warnings: []}},
  UploadModel: {uploadModel: {success: true}},
  UploadSampleFile: {uploadFile: {success: true}},
}
let models: string[]
let requests: [string, unknown][] //the name and variables of each GraphQL request, or the URL of another request
beforeEach(() => {
  models = []
  requests = []
  router.push.mockClear()
  router.query = {}
  vi.stubGlobal("fetch", async (url: string, init?: {body: string | FormData}) => {
    if(!init) {
      requests.push([url, undefined])
      return new Promise(() => {})
    }
    const {query, variables} = JSON.parse(init.body instanceof FormData ? init.body.get("operations") as string : init.body)
    const operation = query.match(/(?:query|mutation) (\w+)/)[1]
    requests.push([operation, variables])
    if(operation === "Models") return new Response(JSON.stringify({data: {models: models.map(name => ({name, lastModified: 0}))}}))
    return operation in ANSWERS ? new Response(JSON.stringify({data: ANSWERS[operation]})) : new Promise(() => {})
  })
})

const click = (page: Element, text: string) => act(async () => Array.from(page.querySelectorAll("button")).find(b => b.textContent?.includes(text))?.click())
const chooseFile = (page: Element, selector: string, name: string) => act(async () => {
  const input = page.querySelector(selector)!
  Object.defineProperty(input, "files", {value: [new File([], name)]})
  input.dispatchEvent(new Event("change", {bubbles: true}))
})

test.each([
  ["training", Training, "Start Training"],
  ["an upload for an analysis", SettingsForm, "Analyze Files"],
  ["an upload for a summary", ModelSummaryEmptyPage, "View Summary"],
])("%s forgets what the pages loaded, and the run of the model that it replaces", async (_, Form, button) => {
  const cached = ["ModelSummary", {modelName: NAME}]
  for(const [lastModel, samplesLeft] of [["Other.eq", 1], [NAME, 0]] as const) {
    store.dispatch(setResults({inputDataType: "Tabular", modelName: lastModel, runId: 1, samples: [SAMPLE], serverUrl: store.getState().uiSettings.serverUrl}))
    const queryClient = new QueryClient()
    queryClient.setQueryData(cached, "old")

    const page = await render(<Form/>, queryClient)
    await vi.waitFor(() => expect(page.querySelector("#newModelName, input[accept='.eq']")).not.toBeNull())
    if(page.querySelector("#newModelName")) await change(page.querySelector("#newModelName"), "A&B #2 50%")
    if(page.querySelector("input[accept='.eq']")) await chooseFile(page, "input[accept='.eq']", NAME)
    if(page.querySelector("input[multiple]")) await chooseFile(page, "input[multiple]", "data.csv")
    await click(page, button)
    await vi.waitFor(() => expect(queryClient.getQueryData(cached)).toBeUndefined())
    expect(store.getState().inferenceSettings.samples.length).toBe(samplesLeft)
  }
})

test("the summary of an uploaded or selected model opens under its name", async () => {
  const link = "/model-summary-page?" + new URLSearchParams({modelName: NAME})
  for(const offered of [[], [NAME]]) {
    models = offered
    const page = await render(<ModelSummaryEmptyPage/>)
    await vi.waitFor(() => expect(page.querySelector("select")?.value).toBe(offered[0] || "custom"))
    if(offered.length === 0) await chooseFile(page, "input[accept='.eq']", NAME)
    await click(page, "View Summary")
    await vi.waitFor(() => expect(router.push.mock.calls).toStrictEqual([[link]]))
    router.push.mockClear()
  }
})

test("downloads, images and embeddings are requested under the model's name", async () => {
  models = [NAME]
  const page = await render(<DownloadPage/>)
  await vi.waitFor(() => expect(page.textContent).toContain(NAME))
  await act(async () => page.querySelector("button")?.click())
  expect(requests.at(-1)![0]).toMatch(/\/api\/models\/A%26B%20%232%2050%25\.eq$/)

  const plot = await render(
    <ScatterUQDataWrapper inputDataType="Image" modelName={NAME} prototypeSupportEmbeddings={{getPrototypeSupportEmbeddings: [{label: "C1", prototype: [0], trainingExamples: []}]}} runId={1} serverUrl="">
      {props => <p>{props.getSupportExampleImageSrc(3)}</p>}
    </ScatterUQDataWrapper>
  )
  await vi.waitFor(() => expect(plot.textContent).toBe("/api/render-image/support/A%26B%20%232%2050%25.eq/3"))

  router.query = {modelName: "my.equine.eq"}
  await render(<ModelSummaryPage/>)
  expect(requests).toContainEqual(["GetPrototypeSupportEmbeddings", {modelName: "my.equine.eq"}])
})
