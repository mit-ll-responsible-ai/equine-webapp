// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { act } from "react-dom/test-utils"
import { expect, test, vi } from 'vitest'

import type { SampleType } from "@/redux/inferenceSettings"
import { SAMPLE_CONDITIONS } from "@/utils/determineSampleCondition"
import { render } from "@/utils/__tests__/render"

import ScatterUQ from "../ScatterUQ"

const SAMPLE: SampleType = {classProbabilities: {Boot: 0.6, Bag: 0.4}, coordinates: [0], inputData: {dataIndex: 7}, ood: 0}

/** Render a plot with these points from left to right: Boot 0, prototype of Boot, sample, Boot 1, Bag 2, prototype of Bag, Bag 3 */
const renderPlot = (samples?: SampleType[]) => render(<ScatterUQ
  continuity={1} getInferenceSampleImageSrc={i => `/sample/${i}`} getInferenceSampleTabularData={vi.fn()} getSupportExampleImageSrc={i => `/example/${i}`} getSupportExampleTabularData={vi.fn()}
  inputDataType="Image" sampleConditions={samples?.map(() => SAMPLE_CONDITIONS.CLASS_CONFUSION)} samples={samples} srho={1} stress={0} trustworthiness={1}
  prototypeSupportEmbeddings={{getPrototypeSupportEmbeddings: ["Boot", "Bag"].map((label, i) => ({label, prototype: [], trainingExamples: [0, 1].map(j => ({coordinates: [2*i + j + 1], inputData: {dataIndex: 2*i + j}, labels: [], ood: 0}))}))}}
  structuredEmbeddings={{
    labels: [0, 5].map(x => ({prototype: {weight: 1, x: x + 1, y: 5}, trainingExamples: [{weight: 1, x, y: 0}, {weight: 1, x: x + 3, y: 9}]})),
    samples: samples ? [{x: 2, y: 2}] : [],
  }}
/>)
const press = (page: Element, key: string) => act(async () => {
  const event = new KeyboardEvent("keydown", {bubbles: true, cancelable: true, key})
  page.querySelector("[role=listbox]")!.dispatchEvent(event)
  expect(event.defaultPrevented).toBe(key !== "Tab")
})
const panels = (page: Element) => Array.from(page.querySelectorAll("[class$=sidebar], [class*=sidebar_]")).map(panel => panel.querySelector("img")?.getAttribute("src") || panel.textContent!.match(/class average for the label (\w+)/)![1])
const option = (page: Element) => {
  const list = page.querySelector("[role=listbox]")!
  const chosen = document.getElementById(list.getAttribute("aria-activedescendant")!)!
  expect(chosen.parentElement).toBe(list)
  return [chosen.textContent, chosen.getAttribute("aria-posinset"), chosen.getAttribute("aria-setsize")]
}

test("the arrow keys show each point in the second panel, from left to right", async () => {
  const page = await renderPlot([SAMPLE])
  expect(page.querySelector<HTMLElement>("[role=listbox]")!.tabIndex).toBe(0)
  expect(panels(page)).toStrictEqual(["/sample/7", "/example/0"])
  expect(option(page)).toStrictEqual(["Training example of Boot", "1", "7"])
  const shown = [], optionIds = []
  for(const key of ["ArrowRight", "ArrowDown", "ArrowRight", "End", "ArrowRight", "ArrowUp", "ArrowLeft", "Home", "ArrowLeft"]) {
    await press(page, key)
    shown.push(panels(page)[1])
    optionIds.push(page.querySelector("[role=listbox]")!.getAttribute("aria-activedescendant"))
  }
  expect(new Set(optionIds).size).toBe(new Set(shown).size)
  expect(shown).toStrictEqual(["Boot", "/sample/7", "/example/1", "/example/3", "/example/3", "Bag", "/example/2", "/example/0", "/example/0"])
  await press(page, "Enter")
  await press(page, "Tab")
  expect(panels(page)).toStrictEqual(["/sample/7", "/example/0"])
})

test("Enter shows a point in the first panel of a plot without a single sample", async () => {
  const page = await renderPlot()
  expect(panels(page)).toStrictEqual(["/example/0", "/example/2"])
  await press(page, "End")
  await press(page, "ArrowLeft")
  expect(option(page)).toStrictEqual(["Class average of Bag", "5", "6"])
  await press(page, "Enter")
  await press(page, "Home")
  expect(panels(page)).toStrictEqual(["Bag", "/example/0"])
})

test("a ring marks the point of the second panel", async () => {
  const page = await renderPlot([SAMPLE])
  const ring = () => { const r = page.querySelector("rect[class*=ring]")!; return ["x", "y"].map(name => +r.getAttribute(name)! + +r.getAttribute("width")!/2) }
  const place = (href: string) => { const image = page.querySelector(`image[href='${href}']`)!; return ["x", "y"].map(name => +image.getAttribute(name)! + +image.getAttribute("width")!/2) }
  expect(ring()).toStrictEqual(place("/example/0"))
  await press(page, "End")
  expect(ring()).toStrictEqual(place("/example/3"))
})
