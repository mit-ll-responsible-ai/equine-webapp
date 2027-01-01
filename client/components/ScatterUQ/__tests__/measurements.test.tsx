// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { QueryClient } from "@tanstack/react-query"
import { expect, test, vi } from 'vitest'

import { render } from "@/utils/__tests__/render"

import Measurements from "../Measurements"
import RenderInput from "../RenderInput"

/** Render the measurements of a sample beside those of the training examples of each class */
async function renderMeasurements(columnHeaders: string[], sample: number[], classes: {[label: string]: number[][]}) {
  const examples = Object.values(classes).flat()
  const getQuery = (name: string, data: number[][]) => (dataIndex: number) => ({
    queryKey: [name, {dataIndex}] as [string, object], queryFn: async () => ({columnHeaders, featureData: data[dataIndex]}),
  })
  let dataIndex = 0
  const page = await render(<Measurements
    getInferenceSampleTabularData={getQuery("sample", [sample])}
    getSupportExampleTabularData={getQuery("example", examples)}
    prototypeSupportEmbeddings={{getPrototypeSupportEmbeddings: Object.entries(classes).map(([label, data]) => ({
      label, prototype: [], trainingExamples: data.map(() => ({coordinates: [], inputData: {dataIndex: dataIndex++}, labels: [], ood: 0})),
    }))}}
    sample={{classProbabilities: {}, coordinates: [], inputData: {dataIndex: 0}, ood: 0}}
  />)
  await vi.waitFor(() => expect(page.querySelector("table")).not.toBeNull())
  return page
}
const cells = (page: Element) => Array.from(page.querySelectorAll("tr")).map(row => Array.from(row.children).map(cell => cell.textContent))

test("each measurement of the sample is beside its range in each class, the ones outside a range first", async () => {
  const page = await renderMeasurements(["age", "size", "mass", "speed"], [5, 10, 0.5, -3], {
    cat: [[4, 12, 1, -4], [6, 14, 0.75, -2], [5, 16, 2, -1]],
    dog: [[1, 5, 0.1, -9], [2, 20, 0.9, 7]],
  })
  expect(cells(page)).toStrictEqual([
    ["Measurement", "This sample", "Range of 3 cat examples", "Range of 2 dog examples"],
    ["age", "5", "4 to 6", "1 to 2 ▲ sample is above"],
    ["size", "10", "12 to 16 ▼ sample is below", "5 to 20"],
    ["mass", "0.5", "0.75 to 2 ▼ sample is below", "0.1 to 0.9"],
    ["speed", "-3", "-4 to -1", "-9 to 7"],
  ])
  expect(page.textContent).toContain("2 of the 4 measurements are outside the range of the 3 cat examples in the plot.")
  expect(page.textContent).toContain("1 of the 4 measurements is outside the range of the 2 dog examples in the plot.")
  expect(page.textContent).toContain("not the reason for the verdict")
  expect(Array.from(page.querySelectorAll("table, table *:not(b, b *)")).map(e => e.getAttribute("role"))).not.toContain(null)
})

test("a single example of a class has a value instead of a range", async () => {
  const page = await renderMeasurements(["age", "size"], [5, 10], {cat: [[5, 12]]})
  expect(cells(page)).toStrictEqual([
    ["Measurement", "This sample", "The only cat example"],
    ["size", "10", "12 ▼ sample is below"],
    ["age", "5", "5"],
  ])
  expect(page.textContent).toContain("1 of the 2 measurements is outside the range of the only cat example in the plot.")
  const inside = await renderMeasurements(["age"], [5], {cat: [[5]]})
  expect(inside.textContent).toContain("The measurement is within the range of the only cat example in the plot.")
  expect(inside.textContent).not.toContain("come first")
})

test("a value that the model reads like the end of a range is within the range", async () => {
  const page = await renderMeasurements(["share"], [0.1], {cat: [[Math.fround(0.1)], [Math.fround(0.3)]]})
  expect(Math.fround(0.1)).not.toBe(0.1)
  expect(cells(page)[1]).toStrictEqual(["share", "0.1", "0.1 to 0.3"])
})

test("numbers of all sizes are readable, and different numbers look different", async () => {
  const page = await renderMeasurements(["gap", "bytes", "count", "ratio", "zero"], [0.0000219, 1341641, 2000001, 1/3, 0], {
    cat: [[0.0000021, 8910.4, 2000003, 0.25, 0], [0.0029, 2.5e12, 2000009, 0.5, 0]],
  })
  expect(cells(page).slice(1)).toStrictEqual([
    ["count", "2,000,001", "2,000,003 to 2,000,009 ▼ sample is below"],
    ["gap", "2.19e-5", "2.1e-6 to 0.0029"],
    ["bytes", "1,341,641", "8,910 to 2.5e+12"],
    ["ratio", "0.3333", "0.25 to 0.5"],
    ["zero", "0", "0"],
  ])
  expect((await renderMeasurements(["mass"], [3], {cat: [[1], [2]]})).textContent).toContain("The measurement is outside the range of the 2 cat examples in the plot.")
  const limits = await renderMeasurements(["gap", "bytes"], [0.00099999, 1000000000], {cat: [[0.001, 1000000064], [0.002, 1000000064]]})
  expect(cells(limits).slice(1)).toStrictEqual([
    ["gap", "9.9999e-4", "0.001 to 0.002 ▼ sample is below"],
    ["bytes", "1e+9", "1.0000001e+9 ▼ sample is below"],
  ])
  const close = await renderMeasurements(["mass"], [1.00005], {cat: [[1.00001], [1.00002]]})
  expect(cells(close)[1]).toStrictEqual(["mass", "1.00005", "1.00001 to 1.00002 ▲ sample is above"])
})

test("the next sample does not ask for the same training examples again", async () => {
  const ask = vi.fn(async () => ({columnHeaders: ["age"], featureData: [5]}))
  const getQuery = (name: string) => (dataIndex: number) => ({queryKey: [name, {dataIndex}] as [string, object], queryFn: ask})
  const queryClient = new QueryClient()
  for(const [dataIndex, requests] of [[0, 3], [1, 4]]) {
    const page = await render(<Measurements
      getInferenceSampleTabularData={getQuery("sample")} getSupportExampleTabularData={getQuery("example")}
      prototypeSupportEmbeddings={{getPrototypeSupportEmbeddings: [{label: "cat", prototype: [], trainingExamples: [0, 1].map(dataIndex => ({coordinates: [], inputData: {dataIndex}, labels: [], ood: 0}))}]}}
      sample={{classProbabilities: {}, coordinates: [], inputData: {dataIndex}, ood: 0}}
    />, queryClient)
    await vi.waitFor(() => expect(page.querySelector("table")).not.toBeNull())
    expect(ask).toHaveBeenCalledTimes(requests)
  }
})

test("a panel does not round a small measurement to 0", async () => {
  const getQuery = () => ({queryKey: ["sample", {}] as [string, object], queryFn: async () => ({columnHeaders: ["gap", "share", "bytes"], featureData: [0.0000219, -0.31622, 1341640.754]})})
  const page = await render(<RenderInput dataIndex={0} getInferenceSampleTabularData={getQuery} inputDataType="Tabular"/>)
  await vi.waitFor(() => expect(JSON.parse(page.querySelector("pre")!.textContent!)).toStrictEqual({gap: 0.0000219, share: -0.3162, bytes: 1341640.75}))
})

test("measurements that the server cannot give say why", async () => {
  const fail = () => ({queryKey: ["failing", {}] as [string, object], queryFn: async () => { throw new Error("The data of run 7 is not on the server. Analyze the data files again.") }})
  vi.spyOn(console, "error").mockImplementation(() => {})
  const page = await render(<Measurements
    getInferenceSampleTabularData={fail} getSupportExampleTabularData={fail} prototypeSupportEmbeddings={{getPrototypeSupportEmbeddings: []}}
    sample={{classProbabilities: {}, coordinates: [], inputData: {dataIndex: 0}, ood: 0}}
  />)
  await vi.waitFor(() => expect(page.textContent).toContain("Analyze the data files again."))
})
