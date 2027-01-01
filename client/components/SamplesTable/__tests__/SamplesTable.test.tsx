// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { act } from "react-dom/test-utils"
import { expect, test, vi } from 'vitest'

import ScatterUQDemoDashboard, { DATA_OPTIONS } from "@/components/Dashboard/Demo/ScatterUQDemoDashboard"
import useSampleTable from "@/hooks/useSampleTable"
import type { SampleType } from "@/redux/inferenceSettings"
import { render } from "@/utils/__tests__/render"
import determineSampleCondition, { SAMPLE_CONDITIONS } from "@/utils/determineSampleCondition"
import getMostLikelyClass from "@/utils/getMostLikelyClass"

import SamplesTable from "../SamplesTable"

vi.mock("@/components/ScatterUQ/ScatterUQ", () => ({default: () => null}))

const makeSample = (classProbabilities: SampleType["classProbabilities"], ood: number, dataIndex: number) => ({classProbabilities, coordinates: [], inputData: {dataIndex}, ood})
const SAMPLES = [
  makeSample({Boot: 0.8, Bag: 0.15, Coat: 0.05}, 0.97, 0),
  makeSample({Boot: 0.4, Bag: 0.5, Coat: 0.1}, 0.2, 1),
  makeSample({Boot: 0.03, Bag: 0.07, Coat: 0.9}, 0.9499, 2),
  makeSample({Boot: 0.6999, Bag: 0.0001, Coat: 0.3}, 0.1, 3),
]

function Table({samples}: {samples: SampleType[]}) {
  const rows = samples.map(sample => ({sample, sampleCondition: determineSampleCondition(sample, 70, 95)}))
  return <SamplesTable {...useSampleTable(rows)} classConfidenceThreshold={70} getUrl={() => ""} inDistributionThreshold={95} modelType="EquineProtonet" numSamples={samples.length}/>
}

const rows = (page: Element) => Array.from(page.querySelectorAll("table[aria-labelledby] tbody tr")).map(row => Array.from(row.children).map(cell => cell.textContent?.trim()))
const order = (page: Element) => rows(page).map(([name]) => Number(name?.replace("Sample ", "")))
const headings = (page: Element) => Array.from(page.querySelectorAll("thead th"))
const status = (page: Element) => page.querySelector("[role=status]")?.textContent
const click = (page: Element, text: string) => act(async () => Array.from(page.querySelectorAll("button")).find(b => b.textContent?.trim().startsWith(text))?.click())

test("each sample has a row with its verdict, its two likeliest classes and its scores", async () => {
  const page = await render(<Table samples={SAMPLES}/>)
  expect(rows(page)).toStrictEqual([
    ["Sample 1", "Unfamiliar", "Boot", "80%", "Bag (15%)", "97%"],
    ["Sample 2", "Between classes", "Bag", "50%", "Boot (40%)", "20%"],
    ["Sample 3", "Confident", "Coat", "90%", "Bag (7%)", "94%"],
    ["Sample 4", "Between classes", "Boot", "69%", "Coat (30%)", "10%"],
  ])
  expect(page.querySelectorAll("tbody th[scope=row]").length).toBe(4)
  //the layout for phones has no table boxes, so the roles do not depend on them
  expect(["table", "rowgroup", "row", "columnheader", "rowheader", "cell"].map(role => page.querySelectorAll(`[role=${role}]`).length)).toStrictEqual([1, 2, 5, 6, 4, 20])
  expect(document.getElementById(page.querySelector("table")!.getAttribute("aria-labelledby")!)?.textContent).toBe("Samples")
})

test.each([
  ["Sample", [1, 2, 3, 4], [4, 3, 2, 1]],
  ["Verdict", [3, 2, 4, 1], [1, 2, 4, 3]],
  ["Most likely class", [2, 1, 4, 3], [3, 1, 4, 2]],
  ["Confidence", [2, 4, 1, 3], [3, 1, 4, 2]],
  ["Runner-up", [1, 3, 2, 4], [4, 2, 1, 3]],
  ["Outlier score", [4, 2, 3, 1], [1, 3, 2, 4]],
])("a button sorts the table by %s, in both directions", async (name, ascending, descending) => {
  const page = await render(<Table samples={SAMPLES}/>)
  expect(status(page)).toBe("4 of 4 samples, sorted by sample, ascending.")
  if(name !== "Sample") await click(page, name)
  for(const [direction, expected] of [["ascending", ascending], ["descending", descending]]) {
    expect(order(page)).toStrictEqual(expected)
    expect(headings(page).filter(h => h.hasAttribute("aria-sort")).map(h => [h.textContent?.trim(), h.getAttribute("aria-sort")])).toStrictEqual([[name, direction]])
    expect(status(page)).toBe(`4 of 4 samples, sorted by ${name.toLowerCase()}, ${direction}.`)
    await click(page, name)
  }
})

test("a long table starts with 50 rows, and more follow with the focus on the first new one", async () => {
  const page = await render(<Table samples={Array.from({length: 120}, (_, i) => makeSample({Boot: 1}, i/120, i))}/>)
  expect([order(page).length, status(page)]).toStrictEqual([50, "120 of 120 samples, sorted by sample, ascending. The first 50 are shown."])
  await click(page, "Show 50 more")
  expect([order(page).length, document.activeElement?.textContent]).toStrictEqual([100, "Sample 51"])
  await click(page, "Show 20 more")
  expect(order(page).length).toBe(120)
  expect(page.textContent).not.toContain("Show ")
})

test("a table without samples says how to get some", async () => {
  const page = await render(<Table samples={[]}/>)
  expect(page.textContent).toContain("Select more filters")
  expect(page.querySelector("table")).toBeNull()
})

test.each(DATA_OPTIONS)("the table of the $name follows the filters", async ({name, scatterUqData}) => {
  const page = await render(<ScatterUQDemoDashboard files={[]}/>)
  await act(async () => { location.hash = `example=${name}` })
  await vi.waitFor(() => expect(page.querySelector("a[aria-current=true]")?.textContent).toBe(name))
  const expectRowsWithout = async (condition?: SAMPLE_CONDITIONS, label?: string) => {
    await click(page, "Show ")
    expect(order(page)).toStrictEqual(scatterUqData.filter(({sampleConditions, samples}) => sampleConditions[0] !== condition && getMostLikelyClass(samples[0]) !== label).map(({samples}) => samples[0].inputData.dataIndex + 1))
  }
  await expectRowsWithout()
  for(const condition of Object.values(SAMPLE_CONDITIONS)) {
    const checkbox = document.getElementById(`condition-${condition}`)!, label = getMostLikelyClass(scatterUqData[0].samples[0])
    await act(async () => checkbox.click())
    await expectRowsWithout(condition)
    await act(async () => document.getElementById(`class-${label}`)!.click())
    await expectRowsWithout(condition, label)
    await click(page, "Select All")
  }
})
