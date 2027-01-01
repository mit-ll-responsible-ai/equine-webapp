// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { act } from "react-dom/test-utils"
import { beforeEach, expect, test, vi } from 'vitest'

import ControlBar from "@/components/ControlBar/ControlBar"
import ScatterUQDemoDashboard from "@/components/Dashboard/Demo/ScatterUQDemoDashboard"
import useFilters, { getFilterLabels, sampleMatchesFilters } from "@/hooks/useFilters"
import { change, render } from "@/utils/__tests__/render"
import determineSampleCondition, { SAMPLE_CONDITIONS } from "@/utils/determineSampleCondition"

import getMarks from "../getMarks"

vi.mock("@/components/ScatterUQ/ScatterUQ", () => ({default: () => null}))

const makeSample = (Boot: number, ood: number, dataIndex: number) => ({classProbabilities: {Boot, Bag: 1 - Boot}, coordinates: [], inputData: {dataIndex}, ood})
const [CONFIDENT, BETWEEN, MARKED] = [makeSample(0.9, 0.1, 0), makeSample(0.4, 0.3, 1), makeSample(0.8, 0.97, 2)]
const SAMPLES = [CONFIDENT, BETWEEN, MARKED]
const LABELS = getFilterLabels([CONFIDENT])

const capturing = new Set<Element>() //the element that gets the events of the pressed pointer
let thresholds: number[] //the class confidence threshold and the outlier tolerance of the page
beforeEach(() => {
  capturing.clear()
  Element.prototype.setPointerCapture = function() { capturing.add(this) }
  Element.prototype.hasPointerCapture = function() { return capturing.has(this) }
  thresholds = [70, 95]
})

function Page({modelType}: {modelType?: string}) {
  const { chosen, filters, setChosen, setFilters } = useFilters(LABELS)
  return <>
    <ControlBar
      changeClassConfidenceThreshold={n => { thresholds[0] = n }} changeInDistributionThreshold={n => { thresholds[1] = n }}
      chosen={chosen} classConfidenceThreshold={70} filters={filters} getUrl={() => ""} inDistributionThreshold={95} modelType={modelType} samples={SAMPLES} setChosen={setChosen}
    />
    <button onClick={() => setFilters(LABELS)}>Select All</button>
    <output>{SAMPLES.filter(sample => sampleMatchesFilters(filters, sample, determineSampleCondition(sample, 70, 95), chosen)).map(sample => sample.inputData.dataIndex).join()}</output>
  </>
}

const map = (page: Element) => page.querySelector<HTMLElement>("[role=listbox]")!
const marks = (page: Element) => Array.from(map(page).querySelectorAll<HTMLElement>("[class*=mark]"))
const verdicts = (page: Element) => marks(page).map(mark => Object.values(SAMPLE_CONDITIONS).find(condition => mark.className.includes(condition)))
const limits = (page: Element) => Array.from(page.querySelectorAll<HTMLElement>("[role=slider]"))
const shown = (page: Element) => page.querySelector("output")?.textContent //the indices of the samples that pass the filters and the choice on the map
const option = (page: Element) => page.querySelector("[role=option]")
async function press(element: Element, ...keys: string[]) {
  for(const key of keys) await act(async () => element.dispatchEvent(new KeyboardEvent("keydown", {bubbles: true, key})))
}
async function point(element: Element, type: string, x: number, y: number) {
  await act(async () => element.dispatchEvent(new MouseEvent(type, {bubbles: true, clientX: x, clientY: y})))
  if(type === "pointerup") capturing.clear()
}
const position = (mark: HTMLElement) => [parseFloat(mark.style.left), parseFloat(mark.style.top)] as const
async function click(page: Element, x: number, y: number) {
  for(const type of ["pointermove", "pointerdown", "pointerup"]) await point(map(page), type, x, y)
}
const clickButton = (page: Element, text: string) => act(async () => Array.from(page.querySelectorAll("button")).find(b => b.textContent === text)?.click())

test.each([
  ["EquineProtonet", /fits its class worse than this share of the examples kept out of training/],
  ["EquineGP", /how evenly the model spreads its confidence over the classes/],
  [undefined, /how unusual a sample is for the model/],
])("the marks of an %s follow the verdicts, and its axis says what the score means", async (modelType, meaning) => {
  const page = await render(<Page modelType={modelType}/>)
  expect(verdicts(page)).toStrictEqual(["IN_DISTRO_CONFIDENT", "CLASS_CONFUSION", "OOD"])
  expect(page.textContent).toMatch(meaning)
  const [[x1, y1], [x2, y2], [x3]] = marks(page).map(position)
  expect([x1 < x2 && x2 < x3, y1 < y2]).toStrictEqual([true, true]) //the outlier score grows to the right, the confidence upwards
})

test("a limit on the map and its slider are the same value, with the keyboard and by dragging", async () => {
  const page = await render(<Page/>)
  const [tolerance, confidence] = limits(page)
  const sliders = Array.from(page.querySelectorAll<HTMLInputElement>("input[type=range]"))
  const values = () => [tolerance, confidence].map(limit => Number(limit.getAttribute("aria-valuenow")))
  expect([tolerance, confidence].map(limit => [limit.getAttribute("aria-label"), limit.tabIndex])).toStrictEqual([["Outlier Tolerance on the map", 0], ["Class Confidence Threshold on the map", 0]])

  await press(confidence, "PageUp", "ArrowUp", "ArrowRight")
  await press(tolerance, "End", "ArrowRight", "ArrowDown", "ArrowLeft")
  expect(values()).toStrictEqual([98, 82])
  expect(sliders.map(slider => Number(slider.value))).toStrictEqual([98, 82])
  expect(verdicts(page)).toStrictEqual(["IN_DISTRO_CONFIDENT", "CLASS_CONFUSION", "CLASS_CONFUSION"])
  await vi.waitFor(() => expect(thresholds).toStrictEqual([82, 98]))

  await press(confidence, "End")
  expect(values()[1]).toBe(99)
  await change(sliders[1], "50")
  expect(values()).toStrictEqual([98, 50])

  const [x, y] = position(marks(page)[1]) //a confidence of 60% and an outlier score of 30%
  await point(confidence, "pointermove", 0, y)
  expect(values()).toStrictEqual([98, 50])
  await point(confidence, "pointerdown", 0, 0)
  await point(confidence, "pointermove", 0, y)
  await point(confidence, "pointerup", 0, y)
  await point(confidence, "pointermove", 0, 0)
  await point(tolerance, "pointerdown", 0, 0)
  await point(tolerance, "pointermove", x, 0)
  expect(values()).toStrictEqual([30, 60])
  await point(tolerance, "pointermove", 9999, 0)
  expect(values()).toStrictEqual([100, 60])
})

test("marks are chosen with the pointer, like a filter", async () => {
  const page = await render(<Page/>)
  const isDim = () => marks(page).map(mark => mark.className.includes("dim"))
  const [first, second, third] = marks(page).map(position)
  await click(page, ...third)
  expect([shown(page), isDim()]).toStrictEqual(["2", [true, true, false]])
  await click(page, ...first)
  expect([shown(page), isDim()]).toStrictEqual(["0,2", [false, true, false]])
  expect(page.querySelector("[role=status]")?.textContent).toBe("Chosen: 2 of 3 samples.")
  await click(page, ...third)
  expect(shown(page)).toBe("0")
  await clickButton(page, "Show all samples")
  expect(shown(page)).toBe("0,1,2")
  expect(document.activeElement).toBe(map(page))

  await point(map(page), "pointerdown", first[0] - 20, second[1] + 20)
  await point(map(page), "pointermove", second[0] + 20, first[1] - 20)
  await point(map(page), "pointerup", second[0] + 20, first[1] - 20)
  expect(shown(page)).toBe("0,1")
  await clickButton(page, "Select All")
  expect(shown(page)).toBe("0,1,2")
})

test("marks are read and chosen with the keyboard", async () => {
  const page = await render(<Page modelType="EquineProtonet"/>)
  expect([map(page).tabIndex, option(page)]).toStrictEqual([0, null])
  const read = async (...keys: string[]) => {
    await press(map(page), ...keys)
    expect(map(page).getAttribute("aria-activedescendant")).toBe(option(page)?.id)
    return [option(page)?.textContent, option(page)?.getAttribute("aria-selected"), option(page)?.getAttribute("aria-posinset"), option(page)?.getAttribute("aria-setsize")]
  }
  expect(await read("ArrowRight")).toStrictEqual(["Confident: Boot, 90% confident, outlier score 10%", "false", "1", "3"])
  const first = option(page)!
  expect(await read("ArrowRight")).toStrictEqual(["Between classes: Bag, 60% confident, outlier score 30%", "false", "2", "3"])
  expect([first.isConnected, option(page)?.id === first.id]).toStrictEqual([false, false]) //another element with another id
  expect((await read("End"))[0]).toBe("Unfamiliar: Boot, 80% confident, outlier score 97%")
  expect((await read("ArrowLeft", "Enter"))[1]).toBe("true")
  expect(shown(page)).toBe("1")
  await press(map(page), "Escape")
  expect(shown(page)).toBe("0,1,2")
})

test("the description of a mark stays inside the map, whatever its width", async () => {
  const page = await render(<Page/>)
  for(const mark of marks(page)) {
    await press(map(page), "ArrowRight")
    const { left, transform } = page.querySelector<HTMLElement>("[role=option]")!.style
    const shift = parseFloat(transform.match(/^translateX\((-[\d.]+)%\)$/)?.[1] ?? "")/100
    expect(left).toBe(mark.style.left)
    for(const width of [50, 256, 490]) { //the map has a width of 500 pixels here
      const start = parseFloat(left) + shift*width
      expect([start >= 0, start + width <= 500]).toStrictEqual([true, true])
    }
  }
})

test("the description of a mark names its three most frequent classes", async () => {
  const samples = [5, 4, 3, 2, 1].flatMap((count, i) => Array.from({length: count}, (_, j) => ({...CONFIDENT, classProbabilities: {[`C${i}`]: 0.9}, inputData: {dataIndex: 10*i + j}})))
  const page = await render(<ControlBar chosen={new Set()} filters={getFilterLabels(samples)} getUrl={() => ""} samples={samples} setChosen={() => {}} classConfidenceThreshold={70} inDistributionThreshold={95} changeClassConfidenceThreshold={() => {}} changeInDistributionThreshold={() => {}}/>)
  await press(map(page), "ArrowRight")
  expect(option(page)?.textContent).toBe("15 samples, Confident: C0 (5), C1 (4), C2 (3), other classes (3)")
})

test("3,000 samples share few marks, each on its side of the limits", async () => {
  const samples = Array.from({length: 3000}, (_, i) => makeSample(1 - (i % 7)/20, i < 2000 ? 0.94 + (i % 100)/1000 : 1, i))
  const marks = getMarks(samples, sample => determineSampleCondition(sample, 70, 95), LABELS, new Set([samples[0]]), sample => [300*sample.ood, 300*(1 - sample.classProbabilities.Boot)])
  expect(marks.length).toBeLessThan(60)
  expect(marks.flatMap(mark => mark.samples).length).toBe(3000)
  expect(marks.filter(mark => mark.isChosen).map(mark => mark.samples)).toStrictEqual([[samples[0]]])
  marks.forEach(({condition, samples, x}) => {
    expect(samples.every(sample => determineSampleCondition(sample, 70, 95) === condition)).toBe(true)
    expect(x >= 300*0.95 - 0.001).toBe(condition === SAMPLE_CONDITIONS.OOD)
  })
})

test("the demo shows its 40 samples and its fixed limits", async () => {
  const page = await render(<ScatterUQDemoDashboard files={[]}/>)
  const counts: {[verdict: string]: number} = {}
  for(let i = 0; i < marks(page).length; i++) {
    await press(map(page), "ArrowRight")
    const [, count = "1", verdict] = option(page)!.textContent!.match(/^(?:(\d+) samples, )?([^:]+):/)!
    counts[verdict] = (counts[verdict] || 0) + parseInt(count)
  }
  expect(counts).toStrictEqual({"Confident": 15, "Between classes": 6, "Unfamiliar": 19})
  expect(limits(page)).toStrictEqual([])
  expect(page.textContent).toContain("40 of 40 samples")
  await press(map(page), "Home", "Enter")
  expect(page.textContent).toMatch(/\D\d of 40 samples/)
})
