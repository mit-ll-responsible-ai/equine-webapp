// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { useEffect, useState } from "react"
import { act } from "react-dom/test-utils"
import { beforeEach, expect, test, vi } from 'vitest'

import { change, render } from "@/utils/__tests__/render"

import useRefresh from "@/hooks/useRefresh"
import uploadModelAndSampleFiles from "@/utils/uploadModelAndSampleFiles"

import Training from "../Training"

const ENCODERS = [
  {name: "mine", title: "mine", inputTypes: ["picture", "video"]},
  {name: "facebook/dinov2-small", title: "DINOv2 small (88 MB)", inputTypes: ["picture", "video"]},
  {name: "openai/whisper-tiny", title: "Whisper tiny (151 MB)", inputTypes: ["sound"]},
]
const CLASSES = [{label: "cats", numExamples: 12}, {label: "dogs", numExamples: 1}]
let page: HTMLElement
let refresh: () => void
let setIsLeft: (isLeft: boolean) => void //leaves the training page or goes back to it
function App() {
  const [isLeft, set] = useState(false), refreshPages = useRefresh()
  useEffect(() => { [refresh, setIsLeft] = [refreshPages, set] }, [refreshPages])
  return isLeft ? null : <Training/>
}
let sent: {name: string, variables: {[name: string]: unknown}}[]
let answers: {[name: string]: object} //the server's answers by the name of the request

beforeEach(async () => {
  sent = []
  answers = {
    DescribeMedia: {data: {describeMedia: {classes: CLASSES, numOtherFiles: 2}}},
    Encoders: {data: {encoders: ENCODERS}},
    StartTraining: {data: {startTraining: {success: true, warnings: []}}},
    UploadEncoder: {data: {uploadEncoder: {inputTypes: ["picture", "video"]}}},
    UploadSampleFile: {data: {uploadFile: {success: true}}},
  }
  vi.stubGlobal("fetch", async (_: string, {body}: {body: FormData | string}) => {
    const {query, variables} = JSON.parse(typeof body === "string" ? body : body.get("operations") as string)
    const name = query.match(/(?:query|mutation) (\w+)/)[1]
    sent.push({name, variables})
    return new Response(JSON.stringify(answers[name]))
  })
  page = await render(<App/>)
})

const field = (id: string) => page.querySelector<HTMLInputElement>("#" + id)
const start = () => page.querySelector<HTMLButtonElement>("#startTraining")!
const names = () => sent.map(({name}) => name).filter(name => name !== "Encoders")
const training = () => sent.find(({name}) => name === "StartTraining")?.variables
const settle = (action: () => void) => act(async () => {
  action()
  await new Promise(resolve => setTimeout(resolve, 20))
})
const select = (input: HTMLInputElement, ...files: File[]) => settle(() => {
  Object.defineProperty(input, "files", {configurable: true, value: files})
  input.dispatchEvent(new Event("change", {bubbles: true}))
})
const zip = () => new File(["zip"], "photos.zip")

test("a table asks for no encoder, and other data for no hidden layers", async () => {
  expect([field("encoder"), field("trainModelType")!.value]).toStrictEqual([null, "EquineProtonet"])
  expect([field("hiddenSizes"), field("activation")]).not.toContain(null)
  expect(page.textContent).toContain("A .csv file needs headings")

  await change(field("inputType"), "picture")
  expect([field("encoder")!.value, field("trainModelType")!.value]).toStrictEqual(["facebook/dinov2-small", "EquineGP"])
  expect([field("hiddenSizes"), field("activation"), field("embOutDim")]).toStrictEqual([null, null, null])
  expect(page.textContent).not.toContain("Embedding Output Dimension")
  expect(page.textContent).toContain("Put the pictures of each class in a folder with the name of the class")

  await change(field("inputType"), "sound")
  expect(Array.from(field("encoder")!.querySelectorAll("option")).map(option => option.textContent)).toStrictEqual(["Whisper tiny (151 MB)", "My own encoder..."])
  expect(page.textContent).toContain("the first 10 seconds of each recording")
})

test("the classes are shown before a training, which does not upload the files again", async () => {
  await change(field("inputType"), "picture")
  expect(start().disabled).toBe(true)
  await select(field("loadSampleFiles")!, zip())
  expect(names()).toStrictEqual(["UploadSampleFile", "DescribeMedia"])
  expect(sent.at(-1)!.variables).toStrictEqual({filenames: ["photos.zip"], inputType: "picture"})
  expect(Array.from(page.querySelectorAll("li")).map(li => li.textContent)).toStrictEqual(["cats: 12 pictures", "dogs: 1 picture"])
  expect(page.textContent).toContain("Files that are left out, because they are no pictures: 2")

  await settle(() => start().click())
  expect(names().filter(name => name !== "DescribeMedia")).toStrictEqual(["UploadSampleFile", "StartTraining"])
  expect(training()).toMatchObject({embOutDim: 0, encoder: "facebook/dinov2-small", inputType: "picture", sampleFilenames: ["photos.zip"], trainModelType: "EquineGP"})
})

test("a file is uploaded again only if another one took its name on the server", async () => {
  const file = zip(), uploads = () => names().filter(name => name === "UploadSampleFile").length
  await change(field("inputType"), "picture")
  await select(field("loadSampleFiles")!, file)
  await select(field("loadSampleFiles")!, new File(["zip"], "more.zip"))
  expect(uploads()).toBe(2)

  setIsLeft(true) //refreshing the pages meanwhile forgets the classes
  await settle(() => refresh())
  await settle(() => setIsLeft(false))
  expect([uploads(), page.querySelectorAll("li").length]).toStrictEqual([2, 2])

  await uploadModelAndSampleFiles(null, [zip()]) //another page uploads a file with the same name
  await settle(() => start().click())
  expect(uploads()).toBe(4)
  expect(names().lastIndexOf("UploadSampleFile")).toBeLessThan(names().indexOf("StartTraining"))
})

test("a table is uploaded when its training starts, without an encoder", async () => {
  await select(field("loadSampleFiles")!, new File(["a,label"], "data.csv"))
  expect(names()).toStrictEqual([])
  await settle(() => start().click())
  expect(names()).toStrictEqual(["UploadSampleFile", "StartTraining"])
  expect(training()).toMatchObject({inputType: "table"})
  expect(training()!.encoder).toBeUndefined()
})

test.each([
  [{data: {describeMedia: {classes: CLASSES.slice(0, 1), numOtherFiles: 0}}}, "Only 1 class found. A model needs at least 2."],
  [{errors: [{message: "'photos.zip' has no pictures."}]}, "'photos.zip' has no pictures."],
])("files that cannot train stop the training: %j", async (answer, message) => {
  answers.DescribeMedia = answer
  await change(field("inputType"), "picture")
  await select(field("loadSampleFiles")!, zip())
  expect(page.textContent).toContain(message)
  expect(start().disabled).toBe(true)
})

test("another kind of data removes the files, which are not of this kind", async () => {
  await change(field("inputType"), "picture")
  await select(field("loadSampleFiles")!, zip())
  await change(field("inputType"), "video")
  expect(page.textContent).not.toContain("photos.zip")
  expect(page.querySelectorAll("li").length).toBe(0)
})

test("an uploaded encoder is chosen, and a refused one is not", async () => {
  await change(field("inputType"), "picture")
  await select(field("loadSampleFiles")!, zip())
  await change(field("encoder"), ".")
  expect([start().disabled, start().textContent]).toStrictEqual([true, "Upload Your Encoder"])
  const upload = () => Array.from(page.querySelectorAll("button")).find(b => b.textContent === "Upload Encoder")!
  expect(upload().disabled).toBe(true)
  await change(field("encoderName"), " new ")
  const files = ["config.json", "model.safetensors", "preprocessor_config.json"].map(name => new File(["x"], name))
  await select(field("encoderFiles")!, ...files)

  answers.UploadEncoder = {errors: [{message: "The server cannot use this encoder."}]}
  await settle(() => upload().click())
  expect(page.textContent).toContain("The server cannot use this encoder.")
  expect(field("encoder")!.value).toBe(".")

  answers.UploadEncoder = {data: {uploadEncoder: {inputTypes: ["sound"]}}}
  await settle(() => upload().click())
  expect(page.textContent).toContain("The server has the encoder new now, but it reads recordings, and your data is pictures.")
  expect(field("encoder")!.value).toBe(".")

  answers.UploadEncoder = {data: {uploadEncoder: {inputTypes: ["picture", "video"]}}}
  answers.Encoders = {data: {encoders: [{name: "new", title: "new", inputTypes: ["picture"]}, ...ENCODERS]}}
  await settle(() => upload().click())
  expect(field("encoder")!.value).toBe("new")
  await settle(() => start().click())
  expect(training()).toMatchObject({encoder: "new"})
})

test("a refusal of the encoder is shown at its field", async () => {
  answers.StartTraining = {errors: [{extensions: {argument: "encoder"}, message: "The server could not download it."}]}
  await change(field("inputType"), "picture")
  await select(field("loadSampleFiles")!, zip())
  await settle(() => start().click())
  expect(document.getElementById("encoderError")!.textContent).toBe("The server could not download it.")
  expect(document.activeElement).toBe(field("encoder"))
})
