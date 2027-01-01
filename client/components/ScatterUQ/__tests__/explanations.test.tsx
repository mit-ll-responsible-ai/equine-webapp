// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { renderToStaticMarkup } from "react-dom/server"
import { act } from "react-dom/test-utils"
import { expect, test, vi } from 'vitest'

import { SAMPLE_CONDITIONS } from "@/utils/determineSampleCondition"
import getOutlierScoreText from "@/utils/getOutlierScoreText"
import { render } from "@/utils/__tests__/render"

import ScatterUQ from "../ScatterUQ"
import { SampleConditionText } from "../SampleConditionText"

test.each([
  [SAMPLE_CONDITIONS.IN_DISTRO_CONFIDENT, 0.936, 0.236, 95, ["Boot", "94% confident", "threshold of 70%", "outlier score, 24%, is within your tolerance of 95%"]],
  [SAMPLE_CONDITIONS.IN_DISTRO_CONFIDENT, 0.7, 0.9499, 95, ["70% confident", "outlier score, 94%, is within your tolerance of 95%"]],
  [SAMPLE_CONDITIONS.IN_DISTRO_CONFIDENT, 0.94, 1, 100, ["outlier score, 100%, is within your tolerance of 100%"]],
  [SAMPLE_CONDITIONS.CLASS_CONFUSION, 0.6999, 0.2, 95, ["CLASS_CONFUSION", "Boot with 69% and Bag with 30%", "threshold is 70%"]],
  [SAMPLE_CONDITIONS.OOD, 0.94, 0.95, 95, ["OOD", "outlier score, 95%, reaches your tolerance of 95%"]],
])("%s with confidence %d and outlier score %d", (condition, confidence, ood, inDistributionThreshold, expected) => {
  const text = renderToStaticMarkup(
    <SampleConditionText
      classConfidenceThreshold={70}
      condition={condition}
      inDistributionThreshold={inDistributionThreshold}
      sample={{classProbabilities: {Boot: confidence, Bag: 1 - confidence}, coordinates: [], inputData: {dataIndex: 0}, ood}}
      sortedLabels={["Boot", "Bag"].map(label => ({label, prototype: [], trainingExamples: []}))}
    />
  ).replace(/<h4>(.*?)<\/h4>/, "$1 ").replace(/<.*?>/g, "")
  expected.forEach(part => expect(text).toContain(part))
  expect(text).not.toMatch(/prototype|closest|lands/)
})

test("the outlier score compares distances only for a protonet", () => {
  expect(getOutlierScoreText("EquineProtonet")).toMatch(/kept out of training.*closer .* to that class than to the middle of all classes/)
  expect(getOutlierScoreText("EquineGP")).toContain("not a distance")
  expect(getOutlierScoreText()).not.toMatch(/closer|distance|spread/)
})

test.each([[null, false], [[0.7, 0.3], true]])("the help on the metrics says which value is best, scree values: %s", async (scree, namesScree) => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
  const labels = ["Boot", "Bag"].map((label, i) => ({label, prototype: {weight: 1, x: i, y: i}, trainingExamples: [{weight: 1, x: i, y: 1 - i}]}))
  const example = {coordinates: [], inputData: {dataIndex: 0}, labels: [], ood: 0}
  const page = await render(<ScatterUQ
    continuity={1} getInferenceSampleImageSrc={() => ""} getInferenceSampleTabularData={vi.fn()} getSupportExampleImageSrc={() => ""} getSupportExampleTabularData={vi.fn()}
    inputDataType="Image" prototypeSupportEmbeddings={{getPrototypeSupportEmbeddings: labels.map(({label}) => ({label, prototype: [], trainingExamples: [example]}))}}
    scree={scree} srho={1} stress={0} structuredEmbeddings={{labels, samples: []}} trustworthiness={1}
  />)
  await act(async () => page.querySelector<HTMLButtonElement>("button[aria-label=Help]")!.focus())
  await vi.waitFor(() => expect(document.querySelector("[role=tooltip]")?.textContent).toContain("Continuity, Spearman's rank and trustworthiness are best at 1, stress at 0."))
  expect(document.querySelector("[role=tooltip]")?.textContent?.includes("share of the variance")).toBe(namesScree)
})
