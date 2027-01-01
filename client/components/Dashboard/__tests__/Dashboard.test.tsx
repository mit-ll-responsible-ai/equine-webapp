// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { act } from "react-dom/test-utils"
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { SampleType, setResults, setSelectedInputDataType } from "@/redux/inferenceSettings"
import store from "@/redux/store"
import { change, render } from "@/utils/__tests__/render"

import Dashboard from "../Dashboard"
import EmptyDashboard from "../EmptyDashboard"

const [CONFIDENT, BETWEEN, MARKED] = [[0.9, 0.1, 0], [0.4, 0.5, 0], [0.1, 0.9, 0.97]].map(([Boot, Bag, ood], dataIndex) => (
  {classProbabilities: {Boot, Bag}, coordinates: [dataIndex], inputData: {dataIndex}, ood}
))

let arePlotsSent: boolean
let labels: string[]
let modelType: string
let plotted: number[][][] //the vectors of each requested plot of one sample
let plotMethods: string[] //the method of each of these plots
let globallyPlotted: number[][][] //the vectors of each requested global plot
let summary: () => Promise<unknown> //the summary is sent after this
beforeEach(() => {
  arePlotsSent = false
  location.hash = ""
  labels = ["Boot", "Bag"]
  plotted = []
  plotMethods = []
  globallyPlotted = []
  modelType = "EquineProtonet"
  summary = () => Promise.resolve()
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal("fetch", async (_: string, {body}: {body: string}) => {
    const {query, variables} = JSON.parse(body)
    if(query.includes("GetPrototypeSupportEmbeddings")) return answer({getPrototypeSupportEmbeddings: labels.map((label, i) => ({label, prototype: [10 + i], trainingExamples: []}))})
    if(query.includes("ModelSummary")) return summary().then(() => answer({modelSummary: {modelType}}))
    if(variables.method === "umap") globallyPlotted.push(variables.data)
    else {
      plotted.push(variables.data)
      plotMethods.push(variables.method)
    }
    if(!arePlotsSent) return new Promise(() => {}) //the plots keep loading
    return answer({dimensionalityReduction: {continuity: 1, embeddings: variables.data.map((_: number[], i: number) => [i, i]), srho: 1, stress: 0, trustworthiness: 1}})
  })
  showSamples([CONFIDENT, BETWEEN, MARKED])
})
const showSamples = (samples: SampleType[]) => store.dispatch(setResults({inputDataType: "Tabular", modelName: "m.eq", runId: 1, samples, serverUrl: store.getState().uiSettings.serverUrl}))
afterEach(() => localStorage.clear())
const answer = (data: object) => new Response(JSON.stringify({data}))

async function openDashboard() {
  const page = await render(<Dashboard/>)
  await vi.waitFor(() => expect(page.querySelector("h1")).not.toBeNull())
  return page
}
const open = async (page: HTMLElement, number: number) => {
  await act(async () => { location.hash = `run=1&sample=${number}` })
  await vi.waitFor(() => expect(page.querySelector("h1")?.textContent).toBe(`Sample ${number}`))
}
const slider = (page: HTMLElement, name: string) => page.querySelector<HTMLInputElement>(`input[aria-label="${name}"]`)

const wait = (ms: number) => act(async () => { await new Promise(resolve => setTimeout(resolve, ms)) })
const button = (page: HTMLElement, text: string) => Array.from(page.querySelectorAll("button")).find(b => b.textContent?.includes(text))
const label = (page: HTMLElement, text: string) => Array.from(page.querySelectorAll("label")).find(l => l.textContent?.trim()===text)

test.each([["EquineProtonet", "Unfamiliar"], ["EquineGP", "Spread over classes"]])("the samples of an %s that reach the tolerance are marked as %s", async (type, name) => {
  modelType = type
  const page = await openDashboard()
  expect(label(page, `${name} (1)`)).toBeDefined()
  await open(page, 3)
  expect(page.querySelector("h2")?.textContent?.trim()).toBe(`${name}: Bag?`)
})

test.each([
  ["EquineProtonet", "pca", "distances in it are only approximate", "with PCA"],
  ["EquineGP", "gp_radial", "only the distances from the sample are exact", "at its true distance from the sample"],
])("the plot of a sample of an %s is made and explained as %s", async (type, method, ...texts) => {
  modelType = type
  const page = await openDashboard()
  await open(page, 1)
  await vi.waitFor(() => expect(plotMethods).toStrictEqual([method]))
  texts.forEach(text => expect(page.textContent).toContain(text))
  expect(page.textContent?.includes("PCA")).toBe(method === "pca")
})

test("no verdict has a name before the type of the model is known", async () => {
  let send = () => {}
  summary = () => new Promise<void>(resolve => { send = resolve })
  const page = await render(<Dashboard/>)
  await wait(50)
  expect(page.textContent).toMatch(/^This browser is storing these results. Remove These ResultsLoading...$/)
  await act(async () => send())
  await vi.waitFor(() => expect(label(page, "Unfamiliar (1)")).toBeDefined())
})

test("the verdict is Outlier, without a long wait, if the summary fails", async () => {
  summary = () => Promise.reject(new Error("no summary"))
  expect(label(await openDashboard(), "Outlier (1)")).toBeDefined()
})

test("a class with the name of a verdict has a filter of its own", async () => {
  showSamples([CONFIDENT, MARKED].map(({classProbabilities: {Boot, Bag}, ...sample}) => ({...sample, classProbabilities: {OOD: Boot, Bag}})))
  const page = await openDashboard()
  await act(async () => label(page, "OOD (1)")?.click())
  expect([label(page, "OOD (1)"), label(page, "Unfamiliar (1)")].map(l => l?.control).map(c => (c as HTMLInputElement).checked)).toStrictEqual([false, true])
  expect(page.textContent).toContain("1 of 2 samples")
})

test.each(["OOD", "CLASS_CONFUSION", "IN_DISTRO_CONFIDENT"])("a confident sample of a class named %s is plotted with its class", async name => {
  labels = ["Boot", name]
  showSamples([{...CONFIDENT, classProbabilities: {Boot: 0.1, [name]: 0.9}}])
  const page = await openDashboard()
  await open(page, 1)
  expect(page.querySelector("h2")?.textContent?.trim()).toBe(`Confident: ${name}`)
  expect(plotted).toContainEqual([[11], CONFIDENT.coordinates])
})

async function uploadSamples(samples: object[], more?: object) {
  const page = await render(<EmptyDashboard/>)
  const input = page.querySelector<HTMLInputElement>("input[type=file]")!
  const data = {modelName: "m.eq", runId: 1, samples, version: "0.1.0", ...more}
  Object.defineProperty(input, "files", {value: [new File([JSON.stringify(data)], "data.json")]})
  await act(async () => input.dispatchEvent(new Event("change", {bubbles: true})))
}

test("an uploaded sample without classes is refused with a way to repair the file", async () => {
  await uploadSamples([CONFIDENT, {...MARKED, classProbabilities: {}, inputData: {dataIndex: 4}}])
  await vi.waitFor(() => expect(store.getState().modal.body).toBe("Sample 5 of the uploaded file has no class probabilities. Download the data again from the dashboard, or delete this sample from the file."))
})

test("an uploaded file whose samples have no place in the analyzed files is refused", async () => {
  await uploadSamples([CONFIDENT, {...MARKED, inputData: undefined}])
  await vi.waitFor(() => expect(store.getState().modal.body).toContain("/samples/1 must have required property 'inputData'"))
})

test("an uploaded file brings its input data type, and a file of an earlier version takes the selected one", async () => {
  store.dispatch(setSelectedInputDataType("Image"))
  for(const [inputDataType, expected] of [["Tabular", "Tabular"], [undefined, "Image"], ["Image", "Image"]]) {
    await uploadSamples([CONFIDENT], {inputDataType, runId: 2})
    await vi.waitFor(() => expect(store.getState().inferenceSettings).toMatchObject({inputDataType: expected, runId: 2}))
    showSamples([])
  }
})

test("the warning about scores that do not add up names the sample like the table", async () => {
  await uploadSamples([CONFIDENT, {...BETWEEN, classProbabilities: {Boot: 0.4, Bag: 0.3}, inputData: {dataIndex: 4}}]) //a file without the samples 2 to 4
  await vi.waitFor(() => expect(store.getState().modal.header).toContain("Invalid Prediction Scores"))
  const cells = (await render(<>{store.getState().modal.body}</>)).querySelectorAll("th, td")
  expect(Array.from(cells).map(cell => cell.textContent)).toStrictEqual(["Sample", "Sum of Class Confidence Scores", "5", "0.7"])
})

test("the filters stay when a threshold changes", async () => {
  const page = await openDashboard()
  await change(slider(page, "Class Confidence Threshold"), "70")
  await vi.waitFor(() => expect(label(page, "Confident (1)")).toBeDefined())
  await act(async () => label(page, "Confident (1)")?.click())
  expect(page.textContent).toContain("2 of 3 samples")
  await change(slider(page, "Class Confidence Threshold"), "40")
  await vi.waitFor(() => expect(label(page, "Confident (2)")).toBeDefined())
  expect(page.textContent).toContain("1 of 3 samples")
})

test("the thresholds start at 70% and 95%, and only a change by the user is stored", async () => {
  localStorage.setItem("classConfidenceThreshold", "95") //stored by an earlier version without a change by the user
  const page = await openDashboard()
  expect([slider(page, "Class Confidence Threshold")?.value, slider(page, "Outlier Tolerance")?.value]).toStrictEqual(["70", "95"])
  await wait(300)
  expect([localStorage.getItem("confidenceThreshold"), localStorage.getItem("inDistributionThreshold")]).toStrictEqual([null, null])
  await change(slider(page, "Class Confidence Threshold"), "80")
  await vi.waitFor(() => expect(localStorage.getItem("confidenceThreshold")).toBe("80"))
  expect(slider(await openDashboard(), "Class Confidence Threshold")?.value).toBe("80")
})

test("the global scatterplot is requested only by its button, also after a change of a filter, a threshold or the choice on the map", async () => {
  const page = await openDashboard()
  const changeBoth = async (threshold: string) => {
    await act(async () => label(page, "Confident (1)")?.click())
    await change(slider(page, "Class Confidence Threshold"), threshold)
    await vi.waitFor(() => expect(localStorage.getItem("confidenceThreshold")).toBe(threshold))
    await wait(50)
  }
  await changeBoth("80")
  expect([plotted, globallyPlotted]).toStrictEqual([[], []])

  await act(async () => button(page, "Draw Global Scatterplot")?.click())
  expect(globallyPlotted.map(vectors => vectors.slice(-2))).toStrictEqual([[BETWEEN.coordinates, MARKED.coordinates]])
  await wait(50)
  expect(globallyPlotted.length).toBe(1)

  await changeBoth("60")
  expect(globallyPlotted.length).toBe(1)
  await act(async () => button(page, "Draw Global Scatterplot")?.click())
  expect(globallyPlotted[1].slice(-3)).toStrictEqual([CONFIDENT, BETWEEN, MARKED].map(sample => sample.coordinates))

  //choose the sample with the highest outlier score on the map
  for(const key of ["End", "Enter"]) await act(async () => page.querySelector("[role=listbox]")!.dispatchEvent(new KeyboardEvent("keydown", {bubbles: true, key})))
  expect(page.textContent).toContain("1 of 3 samples")
  expect(globallyPlotted.length).toBe(2)
  await act(async () => button(page, "Draw Global Scatterplot (1 sample(s))")?.click())
  expect(globallyPlotted[2]).toStrictEqual([[11], MARKED.coordinates])
})

test.each([[0, 0, 0, 3], [0, 95, 2, 1], [70, 0, 0, 3], [99, 100, 0, 0], [0, 100, 3, 0]])("every plot is drawn with a confidence threshold of %d and an outlier tolerance of %d", async (confidence, tolerance, confident, unfamiliar) => {
  arePlotsSent = true
  localStorage.setItem("confidenceThreshold", confidence.toString())
  localStorage.setItem("inDistributionThreshold", tolerance.toString())
  const page = await openDashboard()
  await act(async () => button(page, "Draw Global Scatterplot")?.click())
  const expectInPlot = (count: number) => vi.waitFor(() => expect([page.querySelectorAll("svg[aria-label^=Scatter]").length, page.textContent?.match(/This is an inference sample/g)?.length]).toStrictEqual([1, count]))
  await expectInPlot(2)
  expect([label(page, `Confident (${confident})`), label(page, `Unfamiliar (${unfamiliar})`)]).not.toContain(undefined)
  for(const number of [1, 2, 3]) {
    await open(page, number)
    await expectInPlot(1)
  }
})

test("the global scatterplot stays until other samples or verdicts are shown", async () => {
  arePlotsSent = true
  Element.prototype.setPointerCapture = () => {}
  const page = await openDashboard()
  const map = page.querySelector("[role=listbox]")!
  const press = (key: string) => act(async () => map.dispatchEvent(new KeyboardEvent("keydown", {bubbles: true, key})))
  const point = (type: string, x: number, y: number) => act(async () => map.dispatchEvent(new MouseEvent(type, {bubbles: true, clientX: x, clientY: y})))
  const isShown = () => page.textContent?.includes("This plot is made with UMAP")
  const draw = async () => {
    await act(async () => button(page, "Draw Global Scatterplot")?.click())
    await vi.waitFor(() => expect(isShown()).toBe(true))
  }

  await draw()
  await press("Escape")
  expect(isShown()).toBe(true)
  await act(async () => button(page, "Select All")?.click())
  expect(isShown()).toBe(true)
  await change(slider(page, "Class Confidence Threshold"), "71")
  await vi.waitFor(() => expect(localStorage.getItem("confidenceThreshold")).toBe("71"))
  expect(isShown()).toBe(true)

  await press("End")
  await press("Enter")
  expect(isShown()).toBe(false)
  await draw()
  await point("pointerdown", 400, 0) //drag over the chosen mark
  await point("pointerup", 500, 420)
  expect([page.textContent?.includes("1 of 3 samples"), isShown()]).toStrictEqual([true, true])

  await act(async () => label(page, "Unfamiliar (1)")?.click())
  await act(async () => label(page, "Unfamiliar (1)")?.click())
  expect(isShown()).toBe(false)
  expect(globallyPlotted.length).toBe(2)
})
