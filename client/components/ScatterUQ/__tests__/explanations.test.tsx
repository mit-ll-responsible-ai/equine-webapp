// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { renderToStaticMarkup } from "react-dom/server"
import { act } from "react-dom/test-utils"
import { expect, test, vi } from 'vitest'

import { SAMPLE_CONDITIONS } from "@/utils/determineSampleCondition"
import getOutlierScoreText from "@/utils/getOutlierScoreText"
import { render } from "@/utils/__tests__/render"

import HowToReadPlots from "../HowToReadPlots"
import ScatterUQ from "../ScatterUQ"
import ScatterUQDataWrapper, { restructureVectors } from "../ScatterUQDataWrapper"
import { SampleConditionText } from "../SampleConditionText"

test.each([
  ["EquineGP", SAMPLE_CONDITIONS.IN_DISTRO_CONFIDENT, 0.936, 0.236, 95, ["Confident: Boot", "94% confident", "threshold of 70%", "outlier score, 24%, is within your tolerance of 95%"]],
  ["EquineProtonet", SAMPLE_CONDITIONS.IN_DISTRO_CONFIDENT, 0.7, 0.9499, 95, ["70% confident", "outlier score, 94%, is within your tolerance of 95%"]],
  ["EquineProtonet", SAMPLE_CONDITIONS.IN_DISTRO_CONFIDENT, 0.94, 1, 100, ["outlier score, 100%, is within your tolerance of 100%"]],
  ["EquineProtonet", SAMPLE_CONDITIONS.CLASS_CONFUSION, 0.6999, 0.2, 95, ["Between classes: Boot or Bag", "Boot with 69% and Bag with 30%", "threshold is 70%"]],
  ["EquineProtonet", SAMPLE_CONDITIONS.OOD, 0.94, 0.95, 95, ["Unfamiliar: Boot?", "best guess of the model is Boot with 94%.", "out of distribution (OOD)", "outlier score, 95%, reaches your tolerance of 95%"]],
  ["EquineGP", SAMPLE_CONDITIONS.OOD, 0.55, 0.96, 95, ["Spread over classes: Boot?", "Boot with 55% and Bag with 45%", "does not say that the sample is unlike the training data", "outlier score, 96%, reaches your tolerance of 95%"]],
  [undefined, SAMPLE_CONDITIONS.OOD, 0.94, 0.95, 95, ["Outlier: Boot?", "outlier score, 95%, reaches your tolerance of 95%"]],
])("%s: %s with confidence %d and outlier score %d", (modelType, condition, confidence, ood, inDistributionThreshold, expected) => {
  const text = renderToStaticMarkup(
    <SampleConditionText
      classConfidenceThreshold={70}
      condition={condition}
      inDistributionThreshold={inDistributionThreshold}
      modelType={modelType}
      sample={{classProbabilities: {Boot: confidence, Bag: 1 - confidence}, coordinates: [], inputData: {dataIndex: 0}, ood}}
    />
  ).replace(/<h2>(.*?)<\/h2>/, "$1 ").replace(/<.*?>/g, "")
  expected.forEach(part => expect(text).toContain(part))
  expect(text).not.toMatch(/prototype|closest|lands|CLASS_CONFUSION/)
  expect(/unfamiliar|OOD/i.test(text)).toBe(modelType==="EquineProtonet" && condition===SAMPLE_CONDITIONS.OOD)
})

test("the marks of the samples in a plot follow their verdicts", async () => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
  const samples = [0.9, 0.6, 0.9].map((Boot, dataIndex) => ({classProbabilities: {Bag: 1 - Boot, Boot}, coordinates: [], inputData: {dataIndex}, ood: 0}))
  const point = {weight: 1, x: 0, y: 0}
  const plot = <ScatterUQ
    continuity={1} getInferenceSampleImageSrc={() => ""} getInferenceSampleTabularData={vi.fn()} getSupportExampleImageSrc={() => ""} getSupportExampleTabularData={vi.fn()}
    inputDataType="Image" modelType="EquineProtonet"
    prototypeSupportEmbeddings={{getPrototypeSupportEmbeddings: [{label: "Boot", prototype: [], trainingExamples: []}]}}
    sampleConditions={[SAMPLE_CONDITIONS.IN_DISTRO_CONFIDENT, SAMPLE_CONDITIONS.CLASS_CONFUSION, SAMPLE_CONDITIONS.OOD]} samples={samples} srho={1} stress={0} structuredEmbeddings={{labels: [{prototype: point, trainingExamples: []}], samples: samples.map((_, i) => ({x: i + 1, y: i + 1}))}} trustworthiness={1}
  />
  const page = await render(<>{plot}{plot}</>)
  const gradients = Array.from(page.querySelectorAll("linearGradient"))
  expect(new Set(gradients.map(gradient => gradient.id)).size).toBe(2)
  gradients.forEach(gradient => {
    const samples = Array.from(gradient.closest("svg")!.querySelectorAll("circle[class*=inference]"))
    expect(samples.map(c => c.getAttribute("fill"))).toStrictEqual(["var(--sample)", `url(#${gradient.id})`, "var(--box-background)"])
  })
  expect(page.textContent).toMatch(/marked as\s+Confident.*most likely class is Boot.*marked as\s+Between classes.*most likely class is Boot/)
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

test.each([["umap", true], [undefined, false]])("a plot made with %s says that the distances between its groups are not reliable: %s", async (method, expected) => {
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify({data: {dimensionalityReduction: {embeddings: [[0, 0]]}}})))
  const page = await render(
    <ScatterUQDataWrapper inputDataType="Image" method={method} modelName="m.eq" prototypeSupportEmbeddings={{getPrototypeSupportEmbeddings: [{label: "Boot", prototype: [0], trainingExamples: []}]}} runId={1} serverUrl="">
      {() => <p>plot</p>}
    </ScatterUQDataWrapper>
  )
  await vi.waitFor(() => expect(page.textContent).toContain("plot"))
  expect(page.textContent?.includes("distances between groups are not reliable")).toBe(expected)
})

test("the help names the method that makes the plot of a sample", async () => {
  const fetch = vi.fn(async () => new Response(JSON.stringify({data: {dimensionalityReduction: {embeddings: [[0, 0]]}}})))
  vi.stubGlobal("fetch", fetch)
  const page = await render(<>
    <HowToReadPlots/>
    <ScatterUQDataWrapper inputDataType="Image" modelName="m.eq" prototypeSupportEmbeddings={{getPrototypeSupportEmbeddings: [{label: "Boot", prototype: [0], trainingExamples: []}]}} runId={1} serverUrl="">{() => null}</ScatterUQDataWrapper>
  </>)
  expect(fetch).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({body: expect.stringContaining('"method":"pca"')}))
  expect(page.textContent).toContain("with PCA (principal component analysis)")
})

test.each([0, 95])("the shading follows the outlier scores if all samples reach a tolerance of %d", inDistributionThreshold => {
  const example = {coordinates: [], inputData: {dataIndex: 0}, labels: [{label: "Boot", confidence: 0.9}], ood: 0.25}
  const sample = {classProbabilities: {Boot: 1}, coordinates: [], inputData: {dataIndex: 0}, ood: 0.97}
  const { labels } = restructureVectors([[0, 0], [1, 1], [2, 2]], [{label: "Boot", prototype: [], trainingExamples: [example]}], [sample], [SAMPLE_CONDITIONS.OOD], inDistributionThreshold)
  expect(labels[0].trainingExamples[0].weight).toBe(0.75)
})

test.each([[0, 0, "220", "190"], [0, 1, "220", "350"], [1, 0, "60", "190"]])("points that are equal in a direction are in the middle of it, steps %d and %d", async (x, y, cx, cy) => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
  const points = [0, 1, 2].map(i => ({weight: 1, x: i*x, y: i*y}))
  const example = {coordinates: [0], inputData: {dataIndex: 0}, labels: [{label: "Boot", confidence: 1}], ood: 0}
  const page = await render(<ScatterUQ
    continuity={1} getInferenceSampleImageSrc={() => ""} getInferenceSampleTabularData={vi.fn()} getSupportExampleImageSrc={() => ""} getSupportExampleTabularData={vi.fn()}
    inputDataType="Image" prototypeSupportEmbeddings={{getPrototypeSupportEmbeddings: [{label: "Boot", prototype: [0], trainingExamples: [example]}]}}
    sampleConditions={[SAMPLE_CONDITIONS.IN_DISTRO_CONFIDENT]} samples={[{classProbabilities: {Boot: 1}, coordinates: [0], inputData: {dataIndex: 0}, ood: 0}]}
    srho={1} stress={0} structuredEmbeddings={{labels: [{prototype: points[0], trainingExamples: [points[1]]}], samples: [points[2]]}} trustworthiness={1}
  />)
  expect(["cx", "cy"].map(name => page.querySelector("circle")?.getAttribute(name))).toStrictEqual([cx, cy])
})
