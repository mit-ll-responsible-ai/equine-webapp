// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { act } from "react-dom/test-utils"
import { beforeEach, expect, test, vi } from 'vitest'

import { SampleType } from "@/redux/inferenceSettings"
import { render } from "@/utils/__tests__/render"
import { SAMPLE_CONDITIONS } from "@/utils/determineSampleCondition"

import ScatterUQ from "../ScatterUQ"

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
})

const LIKELIEST = "var(--likeliest-class)", RUNNER_UP = "var(--runner-up-class)", OTHER = "var(--other-class)"
const makeSample = (classProbabilities: SampleType["classProbabilities"]) => ({classProbabilities, coordinates: [0], inputData: {dataIndex: 0}, ood: 0})

/** Render a plot of these classes, with one training example for each */
const renderPlot = (labels: string[], samples?: SampleType[]) => render(<ScatterUQ
  continuity={1} getInferenceSampleImageSrc={() => ""} getInferenceSampleTabularData={vi.fn()} getSupportExampleImageSrc={() => ""} getSupportExampleTabularData={vi.fn()}
  inputDataType="Image" sampleConditions={samples?.map(() => SAMPLE_CONDITIONS.IN_DISTRO_CONFIDENT)} samples={samples} srho={1} stress={0} trustworthiness={1}
  prototypeSupportEmbeddings={{getPrototypeSupportEmbeddings: labels.map((label, i) => ({label, prototype: [], trainingExamples: [{coordinates: [i + 1], inputData: {dataIndex: i}, labels: [], ood: 0}]}))}}
  structuredEmbeddings={{
    labels: labels.map((_, i) => ({prototype: {weight: 1, x: i, y: i}, trainingExamples: [{weight: 1, x: i, y: 1 - i}]})),
    samples: samples?.map((_, i) => ({x: i, y: 2})) || [],
  }}
/>)
const examples = (page: Element) => Array.from(page.querySelectorAll("circle[class*=training]"))
const colors = (page: Element) => examples(page).map(c => c.getAttribute("fill"))
const frames = (page: Element) => Array.from(page.querySelectorAll("svg image")).map(image => image.parentElement!.querySelector("rect")!.getAttribute("stroke"))
const names = (page: Element) => Array.from(page.querySelectorAll("svg text[class*=className]")).map(t => t.textContent)
const dashes = (page: Element, color: string) => Array.from(new Set(Array.from(page.querySelectorAll(`path[stroke="${color}"]`)).map(p => p.getAttribute("stroke-dasharray"))))
const panelColors = (page: Element) => Array.from(page.querySelectorAll<HTMLElement>("[class*=sidebar_], [class$=sidebar]")).map(p => p.style.getPropertyValue("--panel-class"))

test("the plot of one sample shows its most likely class and the runner-up, in any order", async () => {
  const page = await renderPlot(["Bag", "Boot"], [makeSample({Bag: 0.4, Boot: 0.6})])
  expect(names(page)).toStrictEqual(["Bag", "Boot"])
  expect(frames(page)).toStrictEqual([RUNNER_UP, LIKELIEST, "var(--sample)"])
  expect(panelColors(page)).toStrictEqual([LIKELIEST, RUNNER_UP]) //the sample, and the closest training example
  expect(dashes(page, LIKELIEST)).toStrictEqual([null])
  expect(dashes(page, RUNNER_UP)).toStrictEqual(["5 3"])
})

test("a plot of more classes shows the classes of its two panels", async () => {
  const page = await renderPlot(["Bag", "Boot", "Coat"])
  expect(colors(page)).toStrictEqual([LIKELIEST, RUNNER_UP, OTHER])
  await act(async () => examples(page)[2].dispatchEvent(new MouseEvent("mouseover", {bubbles: true})))
  expect(colors(page)).toStrictEqual([LIKELIEST, OTHER, RUNNER_UP])
  expect(panelColors(page)).toStrictEqual([LIKELIEST, RUNNER_UP])
  expect(page.textContent).toContain("Blue")
})
