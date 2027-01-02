// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { act } from "react-dom/test-utils"
import { QueryClient } from "@tanstack/react-query"
import { beforeEach, expect, test, vi } from 'vitest'

import FeedbackModal from "@/components/FeedbackModal/FeedbackModal"
import SettingsForm from "@/components/Landing/SettingsForm/SettingsForm"
import ModelsPage from "@/components/ModelsPage/ModelsPage"
import ModelSummaryPage from "@/components/ModelsPage/ModelSummaryPage"
import MovedPage from "@/components/MovedPage"
import ScatterUQDataWrapper from "@/components/ScatterUQ/ScatterUQDataWrapper"
import Training from "@/components/Training/Training"
import { setResults } from "@/redux/inferenceSettings"
import store from "@/redux/store"
import queryClient from "@/utils/queryClient"
import { change, render } from "@/utils/__tests__/render"

const NAME = "A&B #2 50%.eq"
const SAMPLE = {classProbabilities: {}, coordinates: [], inputData: {dataIndex: 0}, ood: 0}

const router = {push: vi.fn(), query: {}, replace: vi.fn()}
vi.mock("next/router", () => ({useRouter: () => router}))

const SUMMARY = {dateTrained: "2026-12-29", modelType: "EquineProtonet", numTrainExamples: []}
const ANSWERS: {[operation: string]: object} = {
  DimensionalityReduction: {dimensionalityReduction: {embeddings: [[0, 0]]}},
  StartTraining: {startTraining: {success: true, warnings: []}},
  ModelSummary: {modelSummary: SUMMARY},
  UploadModel: {uploadModel: {success: true}},
  UploadSampleFile: {uploadFile: {success: true}},
}
let answers: typeof ANSWERS
let models: string[]
let requests: [string, unknown][] //the name and variables of each GraphQL request, or the URL of another request
beforeEach(() => {
  answers = {...ANSWERS}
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
    return operation in answers ? new Response(JSON.stringify({data: answers[operation]})) : new Promise(() => {})
  })
})

const click = (page: Element, text: string) => act(async () => Array.from(page.querySelectorAll("button")).find(b => b.textContent?.includes(text))?.click())
const chooseFile = (page: Element, selector: string, name: string) => act(async () => {
  const input = page.querySelector(selector)!
  Object.defineProperty(input, "files", {configurable: true, value: [new File([], name)]})
  input.dispatchEvent(new Event("change", {bubbles: true}))
})

test.each([
  ["training", Training, "Start Training"],
  ["an upload for an analysis", SettingsForm, "Analyze Files"],
  ["an upload for a summary", ModelsPage, undefined],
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
    if(button) await click(page, button)
    await vi.waitFor(() => expect(queryClient.getQueryData(cached)).toBeUndefined())
    expect(store.getState().inferenceSettings.samples.length).toBe(samplesLeft)
  }
})

test("the models page opens the summary of a listed or an uploaded model under its name", async () => {
  const link = "/models?" + new URLSearchParams({modelName: NAME})
  models = [NAME]
  const page = await render(<ModelsPage/>)
  await vi.waitFor(() => expect(page.querySelector("tbody a")?.textContent).toBe(NAME))
  expect(page.querySelector("tbody a")!.getAttribute("href")).toBe(link)
  await chooseFile(page, "input[accept='.eq']", NAME)
  await vi.waitFor(() => expect(router.push.mock.calls).toStrictEqual([[link]]))
})

test.each([
  ["models page", ModelsPage, undefined],
  ["home page", SettingsForm, "Analyze Files"],
])("the %s asks before an upload replaces another model", async (_, Page, button) => {
  const answer = globalThis.fetch
  let refusal: object = {message: "This is no model."}
  vi.stubGlobal("fetch", async (url: string, init: {body: string | FormData}) => {
    const response = await answer(url, init)
    const isRefused = init.body instanceof FormData && JSON.parse(init.body.get("operations") as string).variables.replace === false
    return isRefused ? new Response(JSON.stringify({errors: [refusal]})) : response
  })
  const uploads = () => requests.filter(([operation]) => operation === "UploadModel").map(([, variables]) => (variables as {replace: boolean}).replace)
  const upload = async (message: string) => {
    await chooseFile(page, "input[accept='.eq']", NAME)
    if(button) await click(page, button)
    await vi.waitFor(() => expect(document.body.textContent).toContain(message))
  }
  const question = `The server already has another model named ${NAME}.`

  const page = await render(<><Page/><FeedbackModal/></>)
  await vi.waitFor(() => expect(page.querySelector("input[accept='.eq']")).not.toBeNull())
  if(button) await chooseFile(page, "input[multiple]", "data.csv")
  await upload("This is no model.")
  expect(document.body.textContent).not.toContain(question)

  refusal = {message: "Taken", extensions: {argument: "replace"}}
  await upload(question)
  await click(document.body, "Keep the Old Model")
  expect([uploads(), store.getState().modal.show]).toStrictEqual([[false, false], false])

  await vi.waitFor(() => expect(document.querySelector("[role=dialog]")).toBeNull())
  await upload(question)
  await click(document.body, "Replace It")
  await vi.waitFor(() => expect([uploads(), store.getState().modal.show]).toStrictEqual([[false, false, false, true], false]))
  await vi.waitFor(() => button ? expect(requests.at(-1)![0]).toBe("RunInference") : expect(router.push).toHaveBeenCalledOnce())
})

test("the home page asks about the files of the upload, also if the user chose others since, and replaces with them", async () => {
  const sent: [string, boolean][] = [] //the file of each upload of a model, and whether it replaces another one
  let refuse = () => {}
  const answer = globalThis.fetch
  vi.stubGlobal("fetch", async (url: string, init: {body: string | FormData}) => {
    const response = await answer(url, init)
    if(!(init.body instanceof FormData)) return response
    const {modelFile, replace} = JSON.parse(init.body.get("operations") as string).variables
    if(modelFile === undefined) return response
    sent.push([Object.keys(JSON.parse(init.body.get("map") as string))[0], replace])
    if(replace) return response
    return new Promise(resolve => { refuse = () => resolve(new Response(JSON.stringify({errors: [{message: "Taken", extensions: {argument: "replace"}}]}))) })
  })

  const page = await render(<><SettingsForm/><FeedbackModal/></>)
  await vi.waitFor(() => expect(page.querySelector("input[accept='.eq']")).not.toBeNull())
  await chooseFile(page, "input[accept='.eq']", NAME)
  await chooseFile(page, "input[multiple]", "data.csv")
  await click(page, "Analyze Files")
  await vi.waitFor(() => expect(sent.length).toBe(1))

  await chooseFile(page, "input[accept='.eq']", "Later.eq")
  await chooseFile(page, "input[multiple]", "later.csv")
  await act(async () => refuse())
  await vi.waitFor(() => expect(document.body.textContent).toContain(`The server already has another model named ${NAME}.`))
  await click(document.body, "Replace It")
  await vi.waitFor(() => expect(requests.at(-1)).toStrictEqual(["RunInference", {modelName: NAME, sampleFilenames: ["data.csv"]}]))
  expect(sent).toStrictEqual([[NAME, false], [NAME, true]])
})

test("the models page says how to get a model if the server has none", async () => {
  const page = await render(<ModelsPage/>)
  await vi.waitFor(() => expect(page.textContent).toContain("The server has no models. Upload one, or train a new one."))
  expect(Array.from(page.querySelectorAll("a, label")).map(e => e.textContent!.trim())).toStrictEqual(["Upload My Own EQUI(NE)² Model", "Train a New Model"])
})

test("the summary shows the examples as the address says until the user chooses otherwise, and keeps the results as they are", async () => {
  store.dispatch(setResults({inputDataType: "Tabular", modelName: NAME, runId: 1, samples: [SAMPLE], serverUrl: ""}))
  const results = () => ({...store.getState().inferenceSettings, selectedInputDataType: undefined})
  const before = results()
  router.query = {inputDataType: "Image", modelName: NAME}
  const page = await render(<ModelSummaryPage/>)
  await vi.waitFor(() => expect(page.querySelector("select")?.value).toBe("Image"))
  expect(results()).toStrictEqual(before)
  await change(page.querySelector("select"), "Tabular")
  expect(page.querySelector("select")!.value).toBe("Tabular")
  await change(page.querySelector("select"), "Image")
  expect([page.querySelector("select")!.value, results()]).toStrictEqual(["Image", before])
})

test.each([
  ["table", "2) This model reads tables. Select .csv or .pt files with the same columns as the training data."],
  ["sound", "2) This model reads recordings. Select the files themselves, or .zip files of them."],
  [null, undefined],
])("the home page says which files a model takes that reads: %s, and asks for the type of the data only if it is not known", async (inputType, text) => {
  models = [NAME]
  answers.ModelSummary = {modelSummary: {...SUMMARY, inputType}}
  const page = await render(<SettingsForm/>)
  await vi.waitFor(() => expect([
    Array.from(page.querySelectorAll("p")).find(p => p.textContent!.startsWith("2)"))?.textContent, page.querySelector("#inputDataType") === null,
  ]).toStrictEqual([text, text !== undefined]))
})

test.each(["ModelSummary", "GetPrototypeSupportEmbeddings", "DimensionalityReduction"])("the summary page says at once that the server refuses the request %s", async refused => {
  answers.GetPrototypeSupportEmbeddings = {getPrototypeSupportEmbeddings: [{label: "C1", prototype: [0, 1], trainingExamples: []}]}
  delete answers[refused]
  const answer = globalThis.fetch
  vi.stubGlobal("fetch", async (url: string, init: {body: string}) => (
    init.body.includes(`query ${refused}`) ? new Response(JSON.stringify({errors: [{message: "This is refused."}]})) : answer(url, init)
  ))
  router.query = {modelName: `${refused}.eq`}
  const page = await render(<ModelSummaryPage/>, queryClient)
  await vi.waitFor(() => expect(page.textContent).toContain("This is refused."), 500)
})

test.each([["EquineProtonet", true], ["EquineGP", false]])("the help of the bar chart says of an %s whether examples are left out: %s", async (modelType, leavesOut) => {
  answers.ModelSummary = {modelSummary: {...SUMMARY, modelType}}
  router.query = {modelName: NAME}
  const page = await render(<ModelSummaryPage/>)
  await vi.waitFor(() => expect(page.querySelector("h2 [aria-label=Help]")).not.toBeNull())
  await act(async () => page.querySelector<HTMLElement>("h2 [aria-label=Help]")!.focus())
  await vi.waitFor(() => expect(document.querySelector("[role=tooltip]")?.textContent).toContain("how many examples per label the model was trained on."))
  expect(document.querySelector("[role=tooltip]")!.textContent!.includes("set aside")).toBe(leavesOut)
})

test("the earlier addresses of the models page open it with their parameters", async () => {
  history.replaceState(null, "", "/model-summary-page?modelName=A%26B.eq&inputDataType=Image#top")
  await render(<MovedPage/>)
  expect(router.replace.mock.lastCall).toStrictEqual(["/models?modelName=A%26B.eq&inputDataType=Image#top"])
})

test("downloads, images and embeddings are requested under the model's name", async () => {
  models = [NAME]
  const page = await render(<ModelsPage/>)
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
