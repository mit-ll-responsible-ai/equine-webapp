// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { act } from "react-dom/test-utils"
import { expect, test, vi } from 'vitest'

import type { SampleType } from "@/redux/inferenceSettings"
import { SAMPLE_CONDITIONS } from "@/utils/determineSampleCondition"
import { render } from "@/utils/__tests__/render"

import ScatterUQ from "../ScatterUQ"
import chooseImages, { Box, DOT_SIZE } from "../chooseImages"
import getPlotSize from "../getPlotSize"
import type { ScatterUQDataProps } from "../types"

const SIZE = 40
const isApart = (a: Box, b: Box) => Math.abs(a.x - b.x) >= (a.width + b.width)/2 || Math.abs(a.y - b.y) >= (a.height + b.height)/2
const makeBox = ({x, y}: {x: number, y: number}, size: number) => ({height: size, width: size, x, y})

test.each([[1, 700], [2, 700], [25, 700], [50, 700], [50, 200]])("%i images hide no other image, dot or class name in a plot of %i pixels, and no other image fits", (count, width) => {
  let state = count //the numbers of a linear congruential generator are the same in each run
  const random = () => (state = (state*1103515245 + 12345) % 2**31)/2**31*width
  const points = Array.from({length: count}, () => ({x: random(), y: random()}))
  const dots = [{x: random(), y: random()}], names = [{height: 20, width: 80, x: random(), y: random()}]

  const images = chooseImages(new Map(points.map((point, i) => [point, i === 0 ? SIZE + 8 : SIZE])), dots, names)
  expect(count > 2 || images.size === count).toBe(true)
  points.forEach((point, i) => {
    const others = [...points, ...dots].filter(other => other !== point).map(other => makeBox(other, images.get(other as typeof point) || DOT_SIZE))
    expect([...others, ...names].every(other => isApart(makeBox(point, i === 0 ? SIZE + 8 : SIZE), other))).toBe(images.has(point))
  })
})

test("the first of two points that are close together gets its image", () => {
  const [sample, example] = [{x: 100, y: 100}, {x: 110 + SIZE/2, y: 100}]
  expect(chooseImages(new Map([[sample, SIZE], [example, SIZE]]), [], [])).toStrictEqual(new Map([[sample, SIZE]]))
  expect(chooseImages(new Map([[example, SIZE], [sample, SIZE]]), [], [])).toStrictEqual(new Map([[example, SIZE]]))
})

test.each([[340, 28], [1340, 40]])("a plot in a container of %i px has room for images of %i px at its edges", (containerWidth, imageSize) => {
  const { svgHeight, svgWidth, usedHeight, usedLeft, usedTop, usedWidth, ...size } = getPlotSize(containerWidth, 800, 1, true)
  expect(size.imageSize).toBe(imageSize)
  expect(Math.min(usedLeft - 40, usedTop, svgWidth - usedLeft - usedWidth, svgHeight - 30 - usedTop - usedHeight)).toBeGreaterThanOrEqual(imageSize/2)
})


const makeSample = (dataIndex: number): SampleType => ({classProbabilities: {Boot: 0.6, Bag: 0.4}, coordinates: [0], inputData: {dataIndex}, ood: 0})
/** Render a plot of two classes with two training examples each, of which the last two are close together */
const renderPlot = (samples: SampleType[], inputDataType: ScatterUQDataProps["inputDataType"] = "Image", condition = SAMPLE_CONDITIONS.CLASS_CONFUSION) => render(<ScatterUQ
  continuity={1} getInferenceSampleImageSrc={i => `/sample/${i}`} getInferenceSampleTabularData={i => ({queryKey: ["sample", {i}], queryFn: async () => ({columnHeaders: [], featureData: []})})}
  getSupportExampleImageSrc={i => `/example/${i}`} getSupportExampleTabularData={i => ({queryKey: ["example", {i}], queryFn: async () => ({columnHeaders: [], featureData: []})})}
  inputDataType={inputDataType} sampleConditions={samples.map(() => condition)} samples={samples} srho={1} stress={0} trustworthiness={1}
  prototypeSupportEmbeddings={{getPrototypeSupportEmbeddings: ["Boot", "Bag"].map((label, i) => ({label, prototype: [], trainingExamples: [0, 1].map(j => ({coordinates: [2*i + j + 1], inputData: {dataIndex: 2*i + j}, labels: [], ood: 0}))}))}}
  structuredEmbeddings={{
    labels: [
      {prototype: {weight: 1, x: 5, y: 5}, trainingExamples: [{weight: 1, x: 0, y: 10}, {weight: 1, x: 10, y: 10}]},
      {prototype: {weight: 1, x: 5, y: 8}, trainingExamples: [{weight: 1, x: 10, y: 0}, {weight: 1, x: 9.9, y: 0}]},
    ],
    samples: samples.map((_, i) => ({x: i, y: 0})),
  }}
/>)
const images = (page: Element) => Array.from(page.querySelectorAll("svg image")).map(image => [image.getAttribute("href"), image.parentElement!.querySelector("rect")!.getAttribute("stroke")])
const dots = (page: Element) => Array.from(page.querySelectorAll("svg circle")).map(dot => dot.getAttribute("fill"))

test("images take the place of the dots of one sample and its training examples, in frames of their colors", async () => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
  const page = await renderPlot([makeSample(7)])
  expect(images(page)).toStrictEqual([["/example/0", "var(--likeliest-class)"], ["/example/1", "var(--likeliest-class)"], ["/sample/7", "var(--sample)"]])
  expect(dots(page)).toStrictEqual(["var(--runner-up-class)", "var(--runner-up-class)", "black", "black"])

  const panelImages = () => Array.from(page.querySelectorAll("img")).map(image => image.getAttribute("src"))
  expect(panelImages()).toStrictEqual(["/sample/7", "/example/0"])
  await act(async () => page.querySelector("svg image[href='/example/1']")!.dispatchEvent(new MouseEvent("mouseover", {bubbles: true})))
  expect(panelImages()).toStrictEqual(["/sample/7", "/example/1"])
})

test.each([1, 9])("the only training example of a class has an image in place of its prototype, with the sample at the height %i", async y => {
  const page = await render(<ScatterUQ
    continuity={1} getInferenceSampleImageSrc={i => `/sample/${i}`} getInferenceSampleTabularData={vi.fn()} getSupportExampleImageSrc={i => `/example/${i}`} getSupportExampleTabularData={vi.fn()}
    inputDataType="Image" sampleConditions={[SAMPLE_CONDITIONS.CLASS_CONFUSION]} samples={[makeSample(7)]} srho={1} stress={0} trustworthiness={1}
    prototypeSupportEmbeddings={{getPrototypeSupportEmbeddings: ["Boot", "Bag"].map((label, i) => ({label, prototype: [i], trainingExamples: [{coordinates: [i], inputData: {dataIndex: i}, labels: [], ood: 0}]}))}}
    structuredEmbeddings={{labels: [0, 10].map(x => ({prototype: {weight: 1, x, y: x}, trainingExamples: [{weight: 1, x, y: x}]})), samples: [{x: 5, y}]}}
  />)
  expect(images(page).map(([href]) => href)).toStrictEqual(["/example/0", "/example/1", "/sample/7"])
  expect(dots(page)).toStrictEqual([])
  const names = Array.from(page.querySelectorAll("svg text[class*=className]"))
  expect(names.length).toBe(2)
  names.forEach(name => expect(+name.getAttribute("y")!).toBeGreaterThan(14)) //below the top of the plot
})

test.each([
  [SAMPLE_CONDITIONS.IN_DISTRO_CONFIDENT, "var(--sample)"], [SAMPLE_CONDITIONS.CLASS_CONFUSION, "linearGradient"], [SAMPLE_CONDITIONS.OOD, "var(--box-background)"],
])("the frame of a sample with the verdict %s has the fill of its dot", async (condition, expected) => {
  const getFill = (page: Element, mark: Element) => {
    const fill = mark.getAttribute("fill")!
    return fill.startsWith("url(#") ? page.querySelector(`[id="${fill.slice(5, -1)}"]`)!.tagName : fill
  }
  const table = await renderPlot([makeSample(7)], "Tabular", condition)
  expect(getFill(table, table.querySelector("circle[class*=inference]")!)).toBe(expected)
  const page = await renderPlot([makeSample(7)], "Image", condition)
  const image = page.querySelector("image[href='/sample/7']")!, frame = image.parentElement!.querySelector("rect")!
  expect(getFill(page, frame)).toBe(expected)
  const [frameWidth, lineWidth, imageWidth] = [[frame, "width"], [frame, "stroke-width"], [image, "width"]].map(([mark, name]) => +(mark as Element).getAttribute(name as string)!)
  expect((frameWidth - lineWidth - imageWidth)/2).toBeGreaterThanOrEqual(4) //the fill between the line and the image
})

test("a prototype that is apart from the only training example of its class keeps its dot", async () => {
  const page = await render(<ScatterUQ
    continuity={1} getInferenceSampleImageSrc={() => ""} getInferenceSampleTabularData={vi.fn()} getSupportExampleImageSrc={() => ""} getSupportExampleTabularData={vi.fn()}
    inputDataType="Image" srho={1} stress={0} trustworthiness={1}
    prototypeSupportEmbeddings={{getPrototypeSupportEmbeddings: ["Boot", "Bag"].map((label, i) => ({label, prototype: [i], trainingExamples: [{coordinates: [i], inputData: {dataIndex: i}, labels: [], ood: 0}]}))}}
    structuredEmbeddings={{labels: [0, 10].map(x => ({prototype: {weight: 1, x, y: x}, trainingExamples: [{weight: 1, x: x + 5, y: x}]})), samples: []}} //UMAP does not put equal points at the same place
  />)
  expect(dots(page)).toStrictEqual(["var(--likeliest-class)", "var(--runner-up-class)", "black", "black"])
})

test.each([
  ["the model summary", undefined, "Tabular", 2],
  ["a plot of several samples", [makeSample(7), makeSample(8)], "Tabular", 2],
  ["a plot of several samples that are images", [makeSample(7), makeSample(8)], "Image", 2],
  ["the page of a sample with table data", [makeSample(7)], "Tabular", 0],
] as const)("in %s, a prototype at the place of the only training example of its class: %#", async (_, samples, inputDataType, numPrototypes) => {
  const getQuery = (name: string) => (i: number) => ({queryKey: [name, {i}] as [string, object], queryFn: async () => ({columnHeaders: ["age"], featureData: [i]})})
  const page = await render(<ScatterUQ
    continuity={1} getInferenceSampleImageSrc={() => ""} getInferenceSampleTabularData={getQuery("sample")} getSupportExampleImageSrc={() => ""} getSupportExampleTabularData={getQuery("example")}
    inputDataType={inputDataType} sampleConditions={samples?.map(() => SAMPLE_CONDITIONS.CLASS_CONFUSION)} samples={samples as SampleType[] | undefined} srho={1} stress={0} trustworthiness={1}
    prototypeSupportEmbeddings={{getPrototypeSupportEmbeddings: ["Boot", "Bag"].map((label, i) => ({label, prototype: [i], trainingExamples: [{coordinates: [i], inputData: {dataIndex: i}, labels: [], ood: 0}]}))}}
    structuredEmbeddings={{labels: [0, 10].map(x => ({prototype: {weight: 1, x, y: x}, trainingExamples: [{weight: 1, x, y: x}]})), samples: samples?.map((_, i) => ({x: 5, y: i + 1})) || []}}
  />)
  expect(dots(page).filter(color => color === "black").length).toBe(numPrototypes)
  expect(page.querySelectorAll("circle[class*=training]").length).toBe(2)
})

test("a plot of several samples or of measurements asks for no small images", async () => {
  expect(images(await renderPlot([makeSample(7), makeSample(8)]))).toStrictEqual([])
  expect(images(await renderPlot([makeSample(7)], "Tabular"))).toStrictEqual([])
})
