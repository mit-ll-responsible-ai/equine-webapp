// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { mkdirSync, mkdtempSync, writeFileSync } from "fs"
import { tmpdir } from "os"
import { act } from "react-dom/test-utils"
import { beforeEach, expect, test, vi } from 'vitest'

import DemoPage, { getStaticProps } from "@/pages/demo"
import { render } from "@/utils/__tests__/render"
import getOutlierScoreText from "@/utils/getOutlierScoreText"

import readDemoFile, { DemoFile } from "../readDemoFile"

import commandFile from "./demo-file.json" //kept equal to the output of make_demo_data.py by test_make_demo_data.py

const labels = (cat: number, dog: number) => [{label: "cat", confidence: cat}, {label: "dog", confidence: dog}]
const plot = (...embeddings: number[][]) => ({continuity: 1, embeddings, stress: 0, scree: [1], srho: 1, trustworthiness: 1})
const sample = (dataIndex: number, cat: number, ood: number) => ({classProbabilities: {cat, dog: 1 - cat}, coordinates: [dataIndex, 0], inputData: {dataIndex}, ood})

const FILE: DemoFile = {
  name: "Pets",
  description: "Two animals.",
  modelType: "EquineGP",
  samples: [sample(0, 0.1, 0.2), sample(1, 0.4, 0.3), sample(2, 0.8, 0.97)], //confident, between classes and out of distribution
  classes: [
    {label: "cat", prototype: [1, 1], trainingExamples: [{coordinates: [1, 2], inputData: {dataIndex: 0}, labels: labels(0.9, 0.1), ood: 0.25}]},
    {label: "dog", prototype: [5, 5], trainingExamples: [{coordinates: [5, 6], inputData: {dataIndex: 1}, labels: labels(0.3, 0.7), ood: 0.5}]},
  ],
  plots: [0, 10, 20].map(x => [plot([x, 1], [x, 2], [x, 3]), plot([x, 4], [x, 5], [x, 6], [x, 7], [x, 8])]),
  sampleInputs: [0, 1, 2].map(value => ({columnHeaders: ["age"], featureData: [value]})),
  supportInputs: [3, 4].map(value => ({columnHeaders: ["age"], featureData: [value]})),
}

test("a demo file shows each sample with the classes and weights of the dashboard", async () => {
  const example = readDemoFile(FILE)
  expect(example.inputDataType).toBe("Tabular")
  expect(example.scatterUqData.map(row => row.prototypeSupportEmbeddings.getPrototypeSupportEmbeddings.map(entry => entry.label))).toEqual([["dog"], ["dog", "cat"], ["cat", "dog"]])
  expect(example.scatterUqData.map(row => row.structuredEmbeddings)).toEqual([
    {labels: [{prototype: {weight: 1, x: 0, y: 1}, trainingExamples: [{weight: 0.7, x: 0, y: 2}]}], samples: [{x: 0, y: 3}]},
    {
      labels: [
        {prototype: {weight: 1, x: 10, y: 4}, trainingExamples: [{weight: 0.7, x: 10, y: 5}]},
        {prototype: {weight: 1, x: 10, y: 6}, trainingExamples: [{weight: 0.9, x: 10, y: 7}]},
      ],
      samples: [{x: 10, y: 8}],
    },
    {
      labels: [
        {prototype: {weight: 1, x: 20, y: 4}, trainingExamples: [{weight: 0.75, x: 20, y: 5}]},
        {prototype: {weight: 1, x: 20, y: 6}, trainingExamples: [{weight: 0.5, x: 20, y: 7}]},
      ],
      samples: [{x: 20, y: 8}],
    },
  ])
  expect(await example.getInferenceSampleTabularData(2).queryFn()).toEqual({columnHeaders: ["age"], featureData: [2]})
  expect(await example.getSupportExampleTabularData(1).queryFn()).toEqual({columnHeaders: ["age"], featureData: [4]})
})

test("a file of the command holds the plots of the classes that the page shows", () => {
  const example = readDemoFile(commandFile)
  expect(example.globalUmapData.sampleConditions).toStrictEqual(["IN_DISTRO_CONFIDENT", "CLASS_CONFUSION", "OOD"])
  expect(example.scatterUqData.map(row => row.prototypeSupportEmbeddings.getPrototypeSupportEmbeddings.map(entry => entry.label))).toStrictEqual([["2"], ["0", "1"], ["0"]])
  example.scatterUqData.forEach(({prototypeSupportEmbeddings, samples, structuredEmbeddings}) => {
    prototypeSupportEmbeddings.getPrototypeSupportEmbeddings.forEach(({prototype, trainingExamples}, i) => {
      const shown = [structuredEmbeddings.labels[i].prototype, ...structuredEmbeddings.labels[i].trainingExamples]
      const vectors = [prototype, ...trainingExamples.map(e => e.coordinates)]
      expect(shown.length).toBe(vectors.length)
      shown.forEach(({x, y}, j) => { //a projection never makes a distance longer
        const distance = Math.hypot(...vectors[j].map((value, k) => value - samples[0].coordinates[k]))
        expect(Math.hypot(x - structuredEmbeddings.samples[0].x, y - structuredEmbeddings.samples[0].y)).toBeLessThan(distance + 0.001)
      })
    })
  })
})

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
  process.chdir(mkdtempSync(`${tmpdir()}/demo-`))
})
const writeFiles = (files: {[name: string]: object}) => {
  mkdirSync("demo-data", {recursive: true})
  Object.entries(files).forEach(([name, file]) => writeFileSync(`demo-data/${name}`, JSON.stringify(file)))
}

test("the demo page shows the files of its folder in order, each with its own inputs and model type", async () => {
  expect(getStaticProps().props.files).toEqual([])
  const images = (name: string, count: number) => Array.from({length: count}, (_, i) => `data:image/png;base64,${name}${i}`)
  writeFiles({
    "b.json": FILE,
    "c.json": {...FILE, name: "Birds", sampleInputs: [...FILE.supportInputs, ...FILE.supportInputs]},
    "a.json": {...FILE, name: "Photos", modelType: "EquineProtonet", sampleInputs: images("sample", 3), supportInputs: images("support", 2)},
    "notes.txt": {},
  })
  const page = await render(<DemoPage {...getStaticProps().props}/>)
  const goTo = async (hash: string, heading: string) => {
    await act(async () => { location.hash = hash })
    await vi.waitFor(() => expect(page.querySelector("h1")?.textContent).toBe(heading))
  }
  const examples = () => Array.from(page.querySelectorAll("a[aria-current]"))
  expect(examples().slice(2).map(a => a.textContent)).toStrictEqual(["Photos", "Pets", "Birds"])
  const open = async (name: string, modelType: string) => {
    await goTo(`example=${name}`, "ScatterUQ Demo")
    await vi.waitFor(() => expect(examples().find(a => a.getAttribute("aria-current") === "true")?.textContent).toBe(name))
    await act(async () => page.querySelector<HTMLElement>("[id*=controlBar] button")!.focus())
    await vi.waitFor(() => expect(document.querySelector("[role=tooltip]")?.textContent).toContain(getOutlierScoreText(modelType)))
    await act(async () => (document.activeElement as HTMLElement).blur())
    const shown: {ages: number[], images: string[], titles: (string | undefined)[]} = {ages: [], images: [], titles: []}
    for(const number of [1, 2, 3]) {
      await goTo(`example=${name}&sample=${number}`, `Sample ${number}`)
      await vi.waitFor(() => expect(page.querySelectorAll("img, pre").length).toBe(2)) //the sample and a training example
      shown.titles.push(page.querySelector("h2")?.textContent?.trim())
      shown.ages.push(...Array.from(page.querySelectorAll("pre")).map(pre => JSON.parse(pre.textContent!).age))
      shown.images.push(...Array.from(page.querySelectorAll("img")).map(img => img.getAttribute("src")!.split(",")[1]))
    }
    return shown
  }

  const photos = await open("Photos", "EquineProtonet")
  expect(photos.titles).toStrictEqual(["Confident: dog", "Between classes: dog or cat", "Unfamiliar: cat?"])
  expect(photos.images).toEqual(["sample0", "support1", "sample1", "support0", "sample2", "support0"])

  const pets = await open("Pets", "EquineGP")
  expect(pets.titles[2]).toBe("Spread over classes: cat?")
  expect(pets.ages).toStrictEqual([0, 4, 1, 3, 2, 3])
  expect((await open("Birds", "EquineGP")).ages).toStrictEqual([3, 4, 4, 3, 3, 3])
})

test.each([
  [{"a.json": {hello: 1}}, /^client\/demo-data\/a.json is not a file that make_demo_data.py writes now: must have required property 'name'. Write it again with the command, or delete it.$/],
  [{"a.json": FILE, "b.json": {...FILE, name: "Birds", plots: []}}, /^client\/demo-data\/b.json is not a file/],
  [{"a.json": FILE, "b.json": FILE}, /^Two examples of the demo page are named "Pets"/],
  [{"a.json": {...FILE, name: "VNAT Example"}}, /^Two examples of the demo page are named "VNAT Example"/],
])("a file that the page cannot show stops the build with a way to repair it", (files, message) => {
  writeFiles(files)
  expect(getStaticProps).toThrow(message)
})

test("a cut-off file is named", () => {
  writeFiles({})
  writeFileSync("demo-data/a.json", '{"name": ')
  expect(getStaticProps).toThrow(/^client\/demo-data\/a.json is not a file .* Write it again with the command, or delete it.$/)
})
