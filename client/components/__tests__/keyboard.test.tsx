// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { act } from "react-dom/test-utils"
import { expect, test, vi } from 'vitest'

import ControlBar from "@/components/ControlBar/ControlBar"
import Filters from "@/components/Filters/Filters"
import InfoTooltip from "@/components/InfoTooltip/InfoTooltip"
import UploadSampleFiles from "@/components/UploadSampleFiles/UploadSampleFiles"
import { render } from "@/utils/__tests__/render"

test.each([false, true])("the sliders have names and reach every percentage, disabled: %s", async (disabled) => {
  const noop = () => {}
  const page = await render(<ControlBar chosen={new Set()} filters={[]} getUrl={() => ""} samples={[]} setChosen={noop} disabled={disabled} classConfidenceThreshold={70} inDistributionThreshold={95} changeClassConfidenceThreshold={noop} changeInDistributionThreshold={noop}/>)
  const sliders = Array.from(page.querySelectorAll<HTMLInputElement>("input[type=range]"))
  expect(sliders.map(s => [s.getAttribute("aria-label"), s.min, s.max, s.disabled])).toStrictEqual([
    ["Outlier Tolerance", "0", "100", disabled], ["Class Confidence Threshold", "0", "99", disabled],
  ])
})

test("a help button shows its tooltip on focus until Escape", async () => {
  const page = await render(<InfoTooltip tooltipContent="What it means"/>)
  const button = page.querySelector<HTMLButtonElement>("button[aria-label=Help]")!
  await act(async () => button.focus())
  await vi.waitFor(() => expect(document.getElementById(button.getAttribute("aria-describedby")!)?.textContent).toBe("What it means"))
  await act(async () => button.dispatchEvent(new KeyboardEvent("keydown", {bubbles: true, key: "Escape"})))
  await vi.waitFor(() => expect(document.querySelector("[role=tooltip]")).toBeNull(), 500)
  expect(document.activeElement).toBe(button)
})

test("the help of the confidence threshold leaves out the samples beyond the outlier tolerance", async () => {
  const noop = () => {}
  const page = await render(<ControlBar chosen={new Set()} filters={[]} getUrl={() => ""} samples={[]} setChosen={noop} classConfidenceThreshold={70} inDistributionThreshold={95} changeClassConfidenceThreshold={noop} changeInDistributionThreshold={noop}/>)
  await act(async () => page.querySelectorAll<HTMLButtonElement>("button[aria-label=Help]")[1].focus())
  await vi.waitFor(() => expect(document.querySelector("[role=tooltip]")?.textContent).toContain('Samples within your outlier tolerance are "Confident" if it is, and "Between classes" if not.'))
})

test("files are removed and labels are selected with buttons", async () => {
  const setSampleFiles = vi.fn(), setFilters = vi.fn()
  const page = await render(<>
    <UploadSampleFiles sampleFiles={[new File([], "a.csv")]} setSampleFiles={setSampleFiles} title="Upload"/>
    <Filters classCounts={{C1: {IN_DISTRO_CONFIDENT: 2, CLASS_CONFUSION: 0, OOD: 0}}} filters={[]} labels={["C1"]} setFilters={setFilters} toggleFilter={() => {}}/>
  </>)
  expect(Array.from(page.querySelectorAll("[role=group]")).map(g => g.getAttribute("aria-label"))).toStrictEqual(["Verdict", "Most likely class"])
  const names = ["Remove a.csv", "Select All", "Deselect All"]
  const buttons = Array.from(page.querySelectorAll("button"))
  expect(buttons.map(b => b.getAttribute("aria-label") || b.textContent)).toStrictEqual(names)
  await act(async () => buttons.forEach(b => b.click()))
  expect([setSampleFiles.mock.calls, setFilters.mock.calls]).toStrictEqual([[[[]]], [[["C1"]], [[]]]])
})
