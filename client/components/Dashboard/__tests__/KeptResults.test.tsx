// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { act } from "react-dom/test-utils"
import { RouterContext } from "next/dist/shared/lib/router-context.shared-runtime"
import type { NextRouter } from "next/router"
import { beforeEach, expect, test, vi } from 'vitest'

import SettingsForm from "@/components/Landing/SettingsForm/SettingsForm"
import Settings from "@/components/Settings/Settings"
import useOtherTabs from "@/hooks/useOtherTabs"
import useRefresh from "@/hooks/useRefresh"
import { Results, clearResults, setSelectedInputDataType } from "@/redux/inferenceSettings"
import store from "@/redux/store"
import { setServerUrl } from "@/redux/uiSettings"
import fakeIndexedDB from "@/utils/__tests__/fakeIndexedDB"
import { change, render } from "@/utils/__tests__/render"
import { renderWithRouter } from "@/utils/__tests__/renderWithRouter"
import * as downloadFile from "@/utils/downloadFile"

import Dashboard from "../Dashboard"

const SAMPLES = [[0.9, 0.1], [0.4, 0.2], [0.8, 0.97]].map(([Boot, ood], dataIndex) => ({coordinates: [dataIndex, 0.5], inputData: {dataIndex}, labels: [{confidence: Boot, label: "Boot"}, {confidence: 1 - Boot, label: "Bag"}], ood}))

let browser: ReturnType<typeof fakeIndexedDB>
let dateTrained: string
let modelError: string //what the server says about the model
let runId: number
beforeEach(() => {
  browser = fakeIndexedDB()
  dateTrained = "2026-12-01T10:00:00"
  modelError = ""
  runId = 7
  sessionStorage.clear()
  reload()
  vi.stubGlobal("fetch", async (_: string, {body}: {body: string | FormData}) => {
    const {query, variables} = JSON.parse(body instanceof FormData ? body.get("operations") as string : body)
    const answer = (data: object) => new Response(JSON.stringify({data}))
    if(query.includes("query Models")) return answer({models: [{name: "m.eq", lastModified: 0}]})
    if(query.includes("RunInference")) return answer({runInference: {runId, samples: SAMPLES}})
    if(query.includes("UploadSampleFile")) return answer({uploadFile: {success: true}})
    if(modelError) return new Response(JSON.stringify({errors: [{message: modelError}]}))
    if(query.includes("ModelSummary")) return answer({modelSummary: {dateTrained, modelType: "EquineProtonet"}})
    if(query.includes("GetPrototypeSupportEmbeddings")) return answer({getPrototypeSupportEmbeddings: ["Boot", "Bag"].map(label => ({label, prototype: [0, 0], trainingExamples: []}))})
    return answer({dimensionalityReduction: {continuity: 1, embeddings: variables.data.map((_: number[], i: number) => [i, i]), srho: 1, stress: 0, trustworthiness: 1}})
  })
})

/** Forget what a tab forgets when it is reloaded */
function reload() {
  store.dispatch(clearResults(""))
  store.dispatch(setSelectedInputDataType("Tabular"))
}

const state = () => store.getState().inferenceSettings
const click = (page: Element, text: string) => act(async () => Array.from(page.querySelectorAll<HTMLElement>("button, a")).find(b => b.textContent?.trim().startsWith(text))!.click())
const waitForText = (page: Element, text: string | RegExp) => vi.waitFor(() => expect(page.textContent).toMatch(text))
const openDashboard = (hash = "") => renderWithRouter(<Dashboard/>, "/dashboard" + hash)

/** Analyze a file on the home page, and wait until the browser has the results or could not store them */
async function analyze() {
  const router = {push: vi.fn(), query: {}} as unknown as NextRouter
  const page = await render(<RouterContext.Provider value={router}><SettingsForm/></RouterContext.Provider>)
  await waitForText(page, "m.eq")
  const input = page.querySelector<HTMLInputElement>("input[multiple]")!
  Object.defineProperty(input, "files", {value: [new File(["1"], "data.csv")]})
  await act(async () => input.dispatchEvent(new Event("change", {bubbles: true})))
  await click(page, "4) Analyze Files")
  await vi.waitFor(() => expect(router.push).toHaveBeenCalledWith("/dashboard"))
  await vi.waitFor(() => expect([state().runId, typeof state().isKept]).toStrictEqual([runId, "boolean"]))
}

test("the results are there after a reload, and a link opens its sample", async () => {
  store.dispatch(setSelectedInputDataType("Image"))
  await analyze()
  const {samples} = state()
  reload()
  expect(state().samples).toStrictEqual([])

  const page = await openDashboard("#run=7&sample=3")
  await waitForText(page, "Unfamiliar: Boot?")
  expect(page.textContent).toContain("This browser keeps these results")
  expect(Array.from(page.querySelectorAll("button")).map(b => b.textContent)).toContain("Remove These Results")
  expect(state()).toMatchObject({inputDataType: "Image", isKept: true, modelName: "m.eq", notice: "", runId: 7, samples})
  await waitForText(await openDashboard(), /3 of 3 samples/)
})

test("one click removes the results from the browser, and the page says so", async () => {
  await analyze()
  const page = await openDashboard()
  await waitForText(page, /This browser keeps these results until you remove them.*Everyone who uses it/)
  page.querySelector("[role=status]")!.setAttribute("data-same", "")
  await click(page, "Remove These Results")
  await waitForText(page, /The results are removed from this browser.*You don't have any data/)
  expect(page.querySelector("[role=status][data-same]")?.textContent).toContain("The results are removed") //in a region that was there before, so that it is announced
  expect(browser.values.size).toBe(0)
  reload()
  expect((await openDashboard()).textContent).not.toContain("are not in this browser")
})

test("the other tabs are told when the browser stores or loses results", async () => {
  const otherTab = new BroadcastChannel("equine-results")
  const messages: unknown[] = []
  otherTab.onmessage = ({data}) => messages.push(data)
  await analyze()
  const [{savedAt}] = Array.from(browser.values.values()) as {savedAt: number}[]
  await vi.waitFor(() => expect(messages).toStrictEqual([savedAt]))
  await click(await render(<Settings/>), "Remove These Results")
  await vi.waitFor(() => expect(messages).toStrictEqual([savedAt, null]))
  otherTab.close()
})

test("only the latest run is kept", async () => {
  await analyze()
  runId = 8
  await analyze()
  expect(Array.from(browser.values.values())).toMatchObject([{results: {runId: 8}}])
})

test.each([
  ["full storage", "putError", new DOMException("", "QuotaExceededError"), /cannot keep these results, because its storage for this page is full.*lost when you reload or close this tab.*[Dd]ownload them/],
  ["blocked storage", "openError", new DOMException("Access is denied.", "SecurityError"), /cannot keep these results, because its storage for this page does not work \(Access is denied.\).*lost when you reload/],
] as const)("%s leaves the results on the page, with a warning", async (_, moment, error, warning) => {
  browser[moment] = error
  await analyze()
  const page = await openDashboard()
  await waitForText(page, warning)
  await waitForText(page, "3 of 3 samples")
  expect(page.textContent).not.toContain("This browser keeps these results")

  reload()
  await waitForText(await openDashboard(), moment === "openError" ? /its storage for this page does not work.*You don't have any data/ : /^You don't have any data/)
})

test.each([
  ["are removed", undefined, "It does not keep the results of an earlier run either.", /^You don't have any data/],
  ["stay if they cannot be removed", new Error("disk"), "The results of an earlier run can still be in this browser.", /Results for model/],
])("if new results cannot be stored, the ones of an earlier run %s, and never look like the latest ones", async (_, removeError, notice, afterReload) => {
  await analyze()
  runId = 8
  Object.assign(browser, {putError: new DOMException("", "QuotaExceededError"), removeError})
  await analyze()
  await waitForText(await openDashboard(), notice)
  expect([state().runId, sessionStorage.length, browser.values.size]).toStrictEqual([8, 0, removeError ? 1 : 0])
  reload()
  const page = await openDashboard()
  await waitForText(page, afterReload)
  expect(page.textContent).not.toMatch(/latest/)
})

test("results that cannot be removed stay on the page, which says so", async () => {
  await analyze()
  const page = await openDashboard()
  await waitForText(page, "This browser keeps these results")
  browser.removeError = new DOMException("The disk is full.", "UnknownError")
  await click(page, "Remove These Results")
  await waitForText(page, /This browser could not remove the results.*The disk is full/)
  expect(page.textContent).toMatch(/Results for model.*3 of 3 samples/)
  expect(state().isKept).toBe(true)
})

test("the results keep their input data type when another one is selected for the next analysis", async () => {
  store.dispatch(setSelectedInputDataType("Image"))
  await analyze()
  const form = await render(<RouterContext.Provider value={{push: vi.fn(), query: {}} as unknown as NextRouter}><SettingsForm/></RouterContext.Provider>)
  const select = Array.from(form.querySelectorAll("select")).find(s => s.value === "Image")!
  await change(select, "Tabular")
  expect([select.value, state().inputDataType]).toStrictEqual(["Tabular", "Image"])
  const page = await openDashboard()
  await waitForText(page, "3 of 3 samples")
  expect(page.querySelector("a[href*=inputDataType]")?.getAttribute("href")).toContain("inputDataType=Image")
  const download = vi.spyOn(downloadFile, "downloadStringAsFile").mockImplementation(() => {})
  await act(async () => page.querySelector<HTMLElement>("button[aria-label='Download all data as JSON file']")!.click())
  expect(JSON.parse(download.mock.lastCall![0]!).inputDataType).toBe("Image")
})

test("a model that is stored under the same name removes the results of the one before, in all tabs", async () => {
  await analyze()
  reload()
  function Refresher() {
    const refresh = useRefresh()
    return <button onClick={() => refresh(nextModel)}>New model</button>
  }
  const messages: unknown[] = []
  const otherTab = new BroadcastChannel("equine-results")
  otherTab.onmessage = ({data}) => messages.push(data)
  const {serverUrl} = store.getState().uiSettings
  let nextModel = "other.eq"
  await click(await render(<Refresher/>), "New model")
  nextModel = "m.eq"
  store.dispatch(setServerUrl("http://other:1"))
  await click(await render(<Refresher/>), "New model")
  store.dispatch(setServerUrl(serverUrl))
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 50)) })
  expect([browser.values.size, messages]).toStrictEqual([1, []])

  await click(await render(<Refresher/>), "New model")
  await vi.waitFor(() => expect([browser.values.size, messages]).toStrictEqual([0, [null]]))
  otherTab.close()
  await waitForText(await openDashboard(), /The results of the model m.eq are removed, because another model was stored under its name.*You don't have any data/)
})

test("results that another version of the page stored are not shown, and the page says what to do", async () => {
  await analyze()
  const [[key, value]] = Array.from(browser.values)
  browser.values.set(key, {...value as object, format: 0})
  reload()
  await waitForText(await openDashboard(), /another version of this page stored.*Analyze the files again.*remove them on the Settings page.*You don't have any data/)
})

test.each([
  ["is gone", () => { modelError = "Model file 'm.eq' is not on the server." }, /Model file 'm.eq' is not on the server/],
  ["was trained again", () => { dateTrained = "2026-12-02T10:00:00" }, /m.eq on the server is not the one that computed these results: it was trained again.*Analyze the files again/],
])("if the model %s, the results can be downloaded and removed", async (_, change, message) => {
  await analyze()
  reload()
  change()
  const page = await openDashboard("#run=7&sample=3")
  await waitForText(page, message)
  expect(page.querySelector("svg[aria-label], table")).toBeNull()

  const download = vi.spyOn(downloadFile, "downloadStringAsFile").mockImplementation(() => {})
  await act(async () => page.querySelector<HTMLElement>("button[aria-label='Download all data as JSON file']")!.click())
  expect(JSON.parse(download.mock.lastCall![0]!)).toMatchObject({inputDataType: "Tabular", modelName: "m.eq", runId: 7, samples: [{ood: 0.1}, {ood: 0.2}, {ood: 0.97}]})
  await click(page, "Remove These Results")
  await waitForText(page, "You don't have any data")
})

test("results of another server are marked", async () => {
  await analyze()
  reload()
  const {serverUrl} = store.getState().uiSettings
  store.dispatch(setServerUrl("http://other:1"))
  const page = await openDashboard()
  await waitForText(page, `These results come from the server at ${serverUrl}, and this page now uses the one at http://other:1.`)
  await act(async () => { store.dispatch(setServerUrl(serverUrl)) })
  expect(page.textContent).not.toContain("These results come from the server")
})

/** Let another tab store or remove results, and tell the other tabs when it stored them */
async function inAnotherTab(savedAt: number | null, change: () => void) {
  const otherTab = new BroadcastChannel("equine-results")
  change()
  await act(async () => { otherTab.postMessage(savedAt); await new Promise(resolve => setTimeout(resolve, 50)) })
  otherTab.close()
}

/** Put results of another run in the place of the kept ones */
function storeRun9() {
  const [[key, value]] = Array.from(browser.values) as [string, {results: Results}][]
  browser.values.set(key, {...value, results: {...value.results, runId: 9}, savedAt: 1})
}

function DashboardOfApp() {
  useOtherTabs()
  return <Dashboard/>
}

test("a later run of another tab does not show up as the run of this one", async () => {
  await analyze()
  const page = await renderWithRouter(<DashboardOfApp/>, "/dashboard")
  await waitForText(page, "This browser keeps these results")
  await inAnotherTab(1, storeRun9)
  await waitForText(page, /does not keep these results anymore, because another tab has later ones.*lost when you reload or close this tab/)
  expect([state().runId, page.textContent?.includes("3 of 3 samples"), page.textContent?.includes("This browser keeps these results")]).toStrictEqual([7, true, false])
  await click(page, "Remove These Results") //the results of this tab, not the ones of the other tab
  expect(browser.values.size).toBe(1)

  reload()
  await waitForText(await openDashboard(), /3 of 3 samples/)
  expect(state().runId).toBe(9)
  reload()
  await waitForText(await openDashboard("#run=7&sample=3"), /Sample 3 of this link belongs to another run/)
})

test("a reloaded tab says that another tab replaced its results", async () => {
  await analyze()
  storeRun9()
  reload()
  await waitForText(await openDashboard(), /This tab showed other results before.*keeps only the latest/)
  reload()
  expect((await openDashboard()).textContent).not.toContain("This tab showed other results before")
})

test("results that another tab removes leave this one too", async () => {
  await analyze()
  const page = await renderWithRouter(<DashboardOfApp/>, "/dashboard")
  await waitForText(page, "This browser keeps these results")
  await inAnotherTab(null, () => browser.values.clear())
  await waitForText(page, /not in this browser anymore, because another tab removed them.*You don't have any data/)
})

test("the Settings page says what the browser stores and removes the results", async () => {
  await analyze()
  reload()
  const page = await render(<Settings/>)
  expect(page.textContent).toMatch(/This browser stores the settings on this page, your two thresholds.*results of your latest analysis/)
  await click(page, "Remove These Results")
  await waitForText(page, "The results are removed from this browser.")
  expect(browser.values.size).toBe(0)
})
