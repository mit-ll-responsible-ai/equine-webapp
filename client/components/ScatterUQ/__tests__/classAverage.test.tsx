// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { renderToStaticMarkup } from "react-dom/server"
import { expect, test } from 'vitest'

import { SAMPLE_CONDITIONS } from "@/utils/determineSampleCondition"

import HowToReadPlots from "../HowToReadPlots"
import ScatterUQ from "../ScatterUQ"
import { PrototypeMessage } from "../PointDetails"

const point = {weight: 1, x: 0, y: 0}
const sample = {classProbabilities: {Bag: 0.1, Boot: 0.9}, coordinates: [], inputData: {dataIndex: 0}, ood: 0}

test.each([
  ["EquineProtonet", /prototype/i, /class average/i],
  ["EquineGP", /class average/i, /prototype/i],
  [undefined, /class average/i, /prototype/i],
])("the pages of an %s call the average of a class %s", (modelType, name, other) => {
  const text = renderToStaticMarkup(<>
    <HowToReadPlots modelType={modelType}/>
    <PrototypeMessage label="Boot" modelType={modelType}/>
    <ScatterUQ
      continuity={1} getInferenceSampleImageSrc={() => ""} getInferenceSampleTabularData={() => ({queryFn: async () => ({columnHeaders: [], featureData: []}), queryKey: ["", {}]})}
      getSupportExampleImageSrc={() => ""} getSupportExampleTabularData={() => ({queryFn: async () => ({columnHeaders: [], featureData: []}), queryKey: ["", {}]})}
      inputDataType="Image" modelType={modelType} prototypeSupportEmbeddings={{getPrototypeSupportEmbeddings: [{label: "Boot", prototype: [], trainingExamples: []}]}}
      sampleConditions={[SAMPLE_CONDITIONS.IN_DISTRO_CONFIDENT]} samples={[sample]} srho={1} stress={0} structuredEmbeddings={{labels: [{prototype: point, trainingExamples: []}], samples: [{x: 1, y: 1}]}} trustworthiness={1}
    />
  </>).replace(/class="[^"]*"/g, "")
  expect(text.match(new RegExp(name, "gi"))!.length).toBeGreaterThanOrEqual(3)
  expect(text).not.toMatch(other)
  expect(text.includes("does not use it")).toBe(modelType === "EquineGP")
})
