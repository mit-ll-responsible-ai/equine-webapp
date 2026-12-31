// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { act } from "react-dom/test-utils"
import { expect, test, vi } from 'vitest'

import ScatterUQDemoDashboard from "@/components/Dashboard/Demo/ScatterUQDemoDashboard"
import SamplesBarChart from "@/components/SamplesBarChart/SamplesBarChart"
import VerdictHelp from "@/components/Verdict/VerdictHelp"
import { render } from "@/utils/__tests__/render"

vi.mock("@/components/ScatterUQ/ScatterUQ", () => ({default: () => null}))

const rows = (page: Element) => Array.from(page.querySelectorAll("table[class*=samplesBarChart] tr")).map(
  row => Array.from(row.querySelectorAll("th, td:not([aria-hidden])")).map(cell => cell.textContent?.trim())
)

test("the demo counts each sample for its most likely class and its verdict", async () => {
  const page = await render(<ScatterUQDemoDashboard files={[]}/>)
  expect(rows(page)).toStrictEqual([
    ["Most Likely Class", "Confident", "Between classes", "Unfamiliar"],
    ["T-shirt/top", "1", "0", "0"], ["Trouser", "3", "0", "1"], ["Pullover", "2", "1", "0"], ["Dress", "1", "0", "0"], ["Coat", "1", "1", "0"],
    ["Sandal", "4", "0", "15"], ["Shirt", "1", "2", "0"], ["Sneaker", "1", "0", "2"], ["Bag", "0", "2", "1"], ["Ankle boot", "1", "0", "0"],
    ["All classes", "15", "6", "19"],
  ])

  expect(Array.from(page.querySelectorAll("table[class*=samplesBarChart] th[scope=row]")).map(th => th.textContent)).toStrictEqual(rows(page).slice(1).map(([name]) => name))

  //show only the unfamiliar sandals
  const label = (text: string) => Array.from(page.querySelectorAll("label")).find(l => l.textContent?.trim()===text)
  for(const text of ["Confident (15)", "Between classes (6)"]) await act(async () => label(text)?.click())
  expect(page.textContent).toContain("Total Records: 19")
  await act(async () => label("Sandal (19)")?.click())
  expect(page.textContent).toContain("Total Records: 4")
})

test("the bars are as long as their counts", async () => {
  const page = await render(<SamplesBarChart classCounts={{Boot: {IN_DISTRO_CONFIDENT: 1, CLASS_CONFUSION: 0, OOD: 3}, Bag: {IN_DISTRO_CONFIDENT: 0, CLASS_CONFUSION: 2, OOD: 0}}} modelType="EquineGP"/>)
  expect(Array.from(page.querySelectorAll<HTMLElement>("[class*=bars] > span")).map(bar => bar.style.width)).toStrictEqual(["25%", "75%", "50%"])
  expect(rows(page)[0]).toContain("Spread over classes")
})

test("the help uses the terms of the paper, but does not call the samples of an EquineGP out of distribution", async () => {
  expect((await render(<VerdictHelp modelType="EquineProtonet"/>)).textContent).toMatch(/calls this class confusion.*Unfamiliar:.*out of distribution \(OOD\)/)
  const help = (await render(<VerdictHelp modelType="EquineGP"/>)).textContent
  expect(help).toMatch(/Spread over classes:.*does not say that the sample is unlike the training data/)
  expect(help).not.toMatch(/unfamiliar|OOD/i)
})
