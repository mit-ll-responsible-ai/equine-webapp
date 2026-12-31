// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { hydrateRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { act } from "react-dom/test-utils"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { beforeEach, expect, test, vi } from 'vitest'

import Dashboard from "@/components/Dashboard/Dashboard"
import ScatterUQDemoDashboard from "@/components/Dashboard/Demo/ScatterUQDemoDashboard"
import { setModelName, setRunId, setSamples } from "@/redux/inferenceSettings"
import store from "@/redux/store"
import { render } from "@/utils/__tests__/render"

//five samples with the numbers 1 to 5. The outlier score orders them as 2, 4, 1, 5, 3
const SAMPLES = [[0.9, 0.3], [0.45, 0.1], [0.8, 0.98], [0.2, 0.2], [0.75, 0.4]].map(([Boot, ood], dataIndex) => (
  {classProbabilities: {Boot, Bag: 1 - Boot}, coordinates: [dataIndex], inputData: {dataIndex}, ood}
))

let plotted: number[][][] //the vectors of each requested plot
beforeEach(() => {
  plotted = []
  history.replaceState(null, "", "/dashboard")
  Element.prototype.setPointerCapture = vi.fn()
  store.dispatch(setModelName("m.eq"))
  store.dispatch(setRunId(7))
  store.dispatch(setSamples(SAMPLES))
  vi.stubGlobal("fetch", async (_: string, {body}: {body: string}) => {
    const {query, variables} = JSON.parse(body)
    const answer = (data: object) => new Response(JSON.stringify({data}))
    if(query.includes("GetPrototypeSupportEmbeddings")) return answer({getPrototypeSupportEmbeddings: ["Boot", "Bag"].map((label, i) => ({label, prototype: [10 + i], trainingExamples: []}))})
    if(query.includes("ModelSummary")) return answer({modelSummary: {modelType: "EquineProtonet"}})
    if(query.includes("DimensionalityReduction")) plotted.push(variables.data)
    return new Promise(() => {})
  })
})

const goTo = (change: () => void) => act(async () => {
  change()
  await new Promise(resolve => window.addEventListener("hashchange", resolve, {once: true}))
})
async function openPage(element: JSX.Element, hash = "") {
  if(hash) await goTo(() => { location.hash = hash })
  const page = await render(element)
  await vi.waitFor(() => expect(page.querySelector("h2, b")).not.toBeNull())
  return page
}
const link = (page: Element, text: string) => Array.from(page.querySelectorAll("a")).find(a => a.textContent?.trim() === text)!
const follow = (page: Element, text: string) => goTo(() => { link(page, text).focus(); link(page, text).click() })
const click = (page: Element, text: string) => act(async () => Array.from(page.querySelectorAll<HTMLElement>("button, label")).find(b => b.textContent?.trim().startsWith(text))!.click())
const order = (page: Element) => Array.from(page.querySelectorAll("table[aria-labelledby] tbody th")).map(th => th.textContent)
const heading = (page: Element) => page.querySelector("h2")?.textContent
const place = (page: Element) => page.querySelector("h2 + p")?.textContent

test("a sample opens from the table at its own address, and the way back leads to the same place", async () => {
  const page = await openPage(<Dashboard/>)
  await click(page, "Outlier score")
  await click(page, "Outlier score")
  await click(page, "Bag (2)")
  const shown = ["Sample 3", "Sample 5", "Sample 1"]
  expect(order(page)).toStrictEqual(shown)
  expect(plotted).toStrictEqual([])

  for(const goBack of [() => history.back(), () => link(page, "All samples").click()]) {
    page.scrollTop = 300
    page.dispatchEvent(new Event("scroll"))
    await follow(page, "Sample 5")
    expect(location.pathname + location.hash).toBe("/dashboard#run=7&sample=5")
    expect([heading(page), document.activeElement?.textContent, page.scrollTop, document.title]).toStrictEqual(["Sample 5", "Sample 5", 0, "EQUI(NE)² - Sample 5"])
    expect(page.querySelector("[role=status]")?.textContent).toMatch(/Confident: Boot.*75% confident/)
    expect(order(page)).toStrictEqual([])
    expect(plotted).toStrictEqual([[[10], SAMPLES[4].coordinates]]) //the prototype and the sample

    await goTo(goBack)
    expect([order(page), page.scrollTop, document.activeElement?.textContent, document.title]).toStrictEqual([shown, 300, "Sample 5", "EQUI(NE)² - Dashboard"])
  }
})

test("the next and previous samples follow the order of the table", async () => {
  const page = await openPage(<Dashboard/>)
  await click(page, "Outlier score")
  await follow(page, "Sample 5")
  expect(place(page)).toBe("4 of 5 in the table, sorted by outlier score, ascending.")
  const isEnd = () => ["Previous", "Next"].map(text => link(page, text).getAttribute("aria-disabled"))
  expect(isEnd()).toStrictEqual(["false", "false"])
  await follow(page, "Next")
  expect([heading(page), document.activeElement?.textContent, isEnd()]).toStrictEqual(["Sample 3", "Next", ["false", "true"]])
  for(const expected of ["Sample 5", "Sample 1", "Sample 4", "Sample 2"]) {
    await follow(page, "Previous")
    expect(heading(page)).toBe(expected)
  }
  expect(isEnd()).toStrictEqual(["true", "false"])
})

test("a single sample that is chosen on the map opens from there, and stays chosen", async () => {
  const page = await openPage(<Dashboard/>)
  const press = (...keys: string[]) => act(async () => keys.forEach(key => page.querySelector("[role=listbox]")!.dispatchEvent(new KeyboardEvent("keydown", {bubbles: true, key}))))
  await press("End")
  await press("Enter")
  expect(order(page)).toStrictEqual(["Sample 3"])
  await follow(page, "Open sample 3")
  expect([heading(page), place(page)]).toStrictEqual(["Sample 3", "1 of 1 in the table, sorted by sample, ascending."])
  await goTo(() => history.back())
  expect([order(page), document.activeElement?.textContent]).toStrictEqual([["Sample 3"], "Open sample 3"])

  await press("Home")
  await press("Enter")
  expect(order(page)).toStrictEqual(["Sample 2", "Sample 3"])
  expect(link(page, "Open sample 3")).toBeUndefined()
})

test("a sample that the table does not show opens from its link", async () => {
  const page = await openPage(<Dashboard/>)
  await click(page, "Bag (2)")
  await goTo(() => { location.hash = "run=7&sample=4" })
  expect([heading(page), place(page)]).toStrictEqual(["Sample 4", "Not in the table, because of the filters or your choice on the map."])
  await follow(page, "Next")
  expect(heading(page)).toBe("Sample 1")
})

test("a link without a sample to open says what to do", async () => {
  const page = await openPage(<Dashboard/>, "run=7&sample=99")
  expect(page.textContent).toMatch(/no sample 99 among the 5 samples.*Choose one in the table/)
  expect(document.activeElement?.textContent).toBe("This link does not open a sample")
  expect(plotted).toStrictEqual([])
  await follow(page, "All samples")
  expect(order(page).length).toBe(5)
  await goTo(() => { location.hash = "run=8&sample=1" })
  expect(page.textContent).toMatch(/another run.*reload this page and upload the JSON file/)
  expect(plotted).toStrictEqual([])

  store.dispatch(setModelName(""))
  expect((await openPage(<Dashboard/>)).textContent).toMatch(/link opens sample 1 of a run.*upload the JSON file.*You don't have any data/)
  expect((await openPage(<Dashboard/>, "run=8")).textContent).not.toContain("This link")
})

test("the links of the demo name its examples", async () => {
  history.replaceState(null, "", "/demo")
  const page = await openPage(<ScatterUQDemoDashboard files={[]}/>)
  const example = () => page.querySelector("a[aria-current=true]")?.textContent
  expect(example()).toBe("Fashion-MNIST Example")
  await follow(page, "VNAT Example")
  expect([example(), location.pathname + location.hash]).toStrictEqual(["VNAT Example", "/demo#example=VNAT+Example"])
  await follow(page, "Sample 9")
  expect([heading(page), location.hash]).toStrictEqual(["Sample 9", "#example=VNAT+Example&sample=9"])
  await vi.waitFor(() => expect(page.querySelectorAll("svg[aria-label^=Scatter]").length).toBe(1))
  expect(page.textContent).toContain("Unfamiliar: chat?")
  await follow(page, "All samples")
  expect(example()).toBe("VNAT Example")

  await goTo(() => { location.hash = "example=Shoes&sample=2" })
  expect(page.textContent).toMatch(/no example named "Shoes".*Choose one of these: Fashion-MNIST Example, VNAT Example/)
  await follow(page, "All samples")
  expect([example(), page.textContent?.includes("Shoes")]).toStrictEqual(["Fashion-MNIST Example", false])
  await goTo(() => { location.hash = "example=Shoes" })
  expect(page.textContent).toContain('no example named "Shoes"')
})

test("a link to a sample of the demo opens on the page that was built without it", async () => {
  history.replaceState(null, "", "/demo")
  const element = <QueryClientProvider client={new QueryClient()}><ScatterUQDemoDashboard files={[]}/></QueryClientProvider>
  const page = await render(<></>)
  page.innerHTML = renderToString(element)
  expect(heading(page)).toBe("ScatterUQ Demo")

  location.hash = "example=VNAT+Example&sample=9"
  const onRecoverableError = vi.fn()
  const root = await act(async () => hydrateRoot(page, element, {onRecoverableError}))
  await vi.waitFor(() => expect(heading(page)).toBe("Sample 9"))
  expect(onRecoverableError).not.toHaveBeenCalled()
  await act(async () => root.unmount())
})
