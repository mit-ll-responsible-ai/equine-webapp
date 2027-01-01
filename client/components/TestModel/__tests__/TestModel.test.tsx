// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { act } from "react-dom/test-utils"
import { QueryClient } from "@tanstack/react-query"
import { beforeEach, expect, test, vi } from 'vitest'

import ModelSummaryPage from "@/components/ModelsPage/ModelSummaryPage"
import { TestModelMutation } from "@/graphql/generated"
import { change, render } from "@/utils/__tests__/render"

const router = {query: {}}
vi.mock("next/router", () => ({useRouter: () => router}))

type Result = TestModelMutation["testModel"]
type Sample = [trueLabel: string, predictedLabel: string, confidence: number, ood?: number]

/** The answer of the server about these samples of a file */
function getResult(labels: string[], samples: Sample[], getFile = (i: number) => `photos.zip/${i}.png`): Result {
  const count = (test: (sample: Sample) => boolean) => samples.filter(test).length
  return {
    brierScore: 0.1234,
    brierSkillScore: 0.8768,
    confusionMatrix: labels.map(label => labels.map(predicted => count(sample => sample[0] === label && sample[1] === predicted))),
    expectedCalibrationError: 0.0456,
    numTestExamples: labels.map(label => ({label, numExamples: count(sample => sample[0] === label)})),
    runId: 7,
    samples: samples.map(([trueLabel, predictedLabel, confidence, ood = 0], i) => ({confidence, inputData: {dataIndex: i, file: getFile(i)}, ood, predictedLabel, trueLabel})),
  }
}
const repeat = (n: number, ...sample: Sample) => Array.from({length: n}, () => sample)

let page: HTMLElement
let queryClient: QueryClient
let summary: object
let answer: object | Promise<Response>
let sent: [name: string, variables: object][]

beforeEach(() => {
  localStorage.clear()
  router.query = {modelName: "pets.eq"}
  summary = {dateTrained: "2026-12-29", inputType: "picture", lastModified: 1, modelType: "EquineGP", numTrainExamples: []}
  sent = []
  vi.stubGlobal("fetch", async (_: string, {body}: {body: FormData | string}) => {
    const {query, variables} = JSON.parse(typeof body === "string" ? body : body.get("operations") as string)
    const name = query.match(/(?:query|mutation) (\w+)/)[1]
    if(name === "GetPrototypeSupportEmbeddings") return new Promise(() => {})
    sent.push([name, variables])
    if(name === "TestModel") return answer instanceof Promise ? answer : new Response(JSON.stringify(answer))
    return new Response(JSON.stringify({data: name === "ModelSummary" ? {modelSummary: summary} : {uploadFile: {success: true}}}))
  })
})

const settle = (action: () => void) => act(async () => {
  action()
  await new Promise(resolve => setTimeout(resolve, 20))
})
const open = async () => {
  queryClient = new QueryClient()
  page = await render(<ModelSummaryPage/>, queryClient)
  await vi.waitFor(() => expect(page.textContent).toContain("Test This Model"))
}
const select = (...names: string[]) => settle(() => {
  const input = page.querySelector("#loadSampleFiles")!
  Object.defineProperty(input, "files", {configurable: true, value: names.map(name => new File(["data"], name))})
  input.dispatchEvent(new Event("change", {bubbles: true}))
})
const button = (text: string) => Array.from(page.querySelectorAll("button")).find(b => b.textContent!.includes(text))!
const click = (text: string) => settle(() => button(text).click())
const testModel = async (result: Result, ...files: string[]) => {
  answer = {data: {testModel: result}}
  await open()
  await select(...(files.length ? files : ["photos.zip"]))
  await click("Test the Model")
}
const texts = (selector: string, within: Element = page) => Array.from(within.querySelectorAll(selector)).map(e => e.textContent!.replace(/\s+/g, " ").trim())
const headline = () => texts("[class*=testResult] > p").slice(0, 2)
const section = (text: string) => Array.from(page.querySelectorAll("details")).find(e => e.querySelector("summary")!.textContent!.includes(text))!

const PETS = getResult(["cats", "dogs", "seals"], [
  ...repeat(8, "cats", "cats", 0.9), ["cats", "dogs", 0.6], ["cats", "seals", 0.8],
  ...repeat(3, "dogs", "dogs", 0.95), ...repeat(2, "dogs", "seals", 0.3, 0.97),
])

test("the form explains the files of the model, and asks for some", async () => {
  await open()
  expect(page.textContent).toContain("files that it was not trained on")
  expect(page.textContent).toContain("Put the pictures of each class in a folder with the name of the class")
  expect(button("Test the Model").disabled).toBe(true)

  summary = {...summary, inputType: null}
  await open()
  expect(page.textContent).toContain("A .csv file needs headings, and one column with the heading \"label\" or \"labels\"")
  expect(page.textContent).toContain("the same columns in the same order and with the same scales as in the training files")
})

test("a test uploads the files, says that it runs, and then what is right", async () => {
  let finish: (response: Response) => void
  answer = new Promise(resolve => { finish = resolve })
  await open()
  await select("photos.zip", "more.zip")
  sent = []
  await click("Test the Model")
  expect(sent.map(([name]) => name)).toStrictEqual(["UploadSampleFile", "UploadSampleFile", "TestModel"])
  expect(sent[2][1]).toStrictEqual({filenames: ["photos.zip", "more.zip"], modelName: "pets.eq"})
  expect(texts("[role=status]")).toStrictEqual(["Uploading the files and testing the model..."])
  expect(button("Testing...").disabled).toBe(true)

  await settle(() => finish(new Response(JSON.stringify({data: {testModel: PETS}}))))
  expect(texts("[role=status]")).toStrictEqual(["The test is done. The result is below."])
  expect(headline()).toStrictEqual(["15 pictures of 2 of the 3 classes of the model, from the files photos.zip, more.zip.", "11 of 15 right (73%)"])
})

test("each verdict says how often it is right, with the names and thresholds of the dashboard", async () => {
  await testModel(PETS)
  expect(texts("table[aria-labelledby] tr")).toStrictEqual(["Confident11 of 12 right", "Between classes0 of 1 right", "Spread over classes0 of 2 right"])

  localStorage.setItem("confidenceThreshold", "93")
  localStorage.setItem("inDistributionThreshold", "98")
  summary = {...summary, modelType: "EquineProtonet"}
  await testModel(PETS)
  expect(texts("table[aria-labelledby] tr")).toStrictEqual(["Confident3 of 3 right", "Between classes8 of 12 right", "Unfamiliarnone"])
  expect(page.textContent).toContain("93%")
})

test.each([
  [[...repeat(570, "a", "a", 0.95), ...repeat(30, "b", "a", 0.95)], "The model is about as confident as it is right, as far as 600 pictures can tell: on average it was 95% confident and 95% right, and up to 1.8 points of difference can be chance."],
  [[...repeat(4, "a", "a", 0.99), ...repeat(1, "b", "a", 0.99)], "On average the model was 99% confident and 80% right, but 5 pictures are too few to tell whether its confidence can be trusted. Test it with at least 30."],
  [[...repeat(80, "a", "a", 0.99), ...repeat(20, "b", "a", 0.99)], "The model is overconfident: on average it was 99% confident, but 80% right."],
  [[...repeat(98, "a", "a", 0.7), ...repeat(2, "b", "a", 0.7)], "The model is less confident than it is right: on average it was 70% confident, but 98% right."],
] as [Sample[], string][])("the confidence is compared with what is right", async (samples, text) => {
  await testModel(getResult(["a", "b"], samples))
  expect(page.textContent).toContain(text)
})

test("the most frequent mix-ups come first, and each shows its pictures", async () => {
  await testModel(PETS)
  expect(texts("ol li")).toStrictEqual([
    "dogs taken for seals: 2 of 5 See them: dogs taken for seals",
    "cats taken for dogs: 1 of 10 See them: cats taken for dogs",
    "cats taken for seals: 1 of 10 See them: cats taken for seals",
  ])
  expect(page.textContent).not.toContain("other mix-up")

  const see = () => Array.from(page.querySelectorAll<HTMLButtonElement>("ol button"))
  expect(see().map(b => b.ariaExpanded)).toStrictEqual(["false", "false", "false"])
  await settle(() => see()[0].click())
  expect(see().map(b => b.ariaExpanded)).toStrictEqual(["true", "false", "false"])
  expect(document.activeElement!.textContent).toBe("dogs taken for seals")
  expect(texts("ul li")).toStrictEqual(["photos.zip/13.png 30% confident Spread over classes", "photos.zip/14.png 30% confident Spread over classes"].map(text => expect.stringMatching(text.replaceAll(" ", " ?"))))
  expect(Array.from(page.querySelectorAll("ul img")).map(img => img.getAttribute("src"))).toStrictEqual([13, 14].map(i => expect.stringMatching(`/api/render-image/inference/7/${i}$`)))

  await settle(() => see()[1].click())
  expect(texts("ul li")).toStrictEqual([expect.stringMatching("photos.zip/8.png ?60% confident ?Between classes")])
  await settle(() => see()[1].click())
  expect(texts("ul li")).toStrictEqual([])
})

test("many mix-ups are counted, and many pictures of one come in parts", async () => {
  const labels = ["a", "b", "c", "d", "e", "f", "g", "h"]
  await testModel(getResult(labels, [...repeat(30, "a", "b", 0.9), ...labels.slice(1).flatMap(label => repeat(2, label, "a", 0.9))]))
  expect(page.querySelectorAll("ol li").length).toBe(5)
  expect(page.textContent).toContain("There are 3 other mix-ups, of 6 pictures in all.")

  await settle(() => page.querySelector<HTMLButtonElement>("ol button")!.click())
  expect(page.querySelectorAll("ul li").length).toBe(12)
  await click("Show 12 more")
  expect(document.activeElement).toBe(page.querySelectorAll("li[id^=example]")[12])
  await click("Show 6 more")
  expect(page.querySelectorAll("ul li").length).toBe(30)
  expect(button("more")).toBeUndefined()
})

test("a mix-up of a table shows the rows of each file", async () => {
  summary = {...summary, inputType: null}
  await testModel(getResult(["0", "1"], [...repeat(3, "0", "0", 0.9), ...repeat(2, "0", "1", 0.8)], i => i < 4 ? "a.csv" : "b.csv"))
  expect(headline()[0]).toBe("5 rows of 1 of the 2 classes of the model, from the file photos.zip.")
  await settle(() => page.querySelector<HTMLButtonElement>("ol button")!.click())
  expect(texts("ul li")).toStrictEqual(["Row 4 of a.csv", "Row 1 of b.csv"].map(text => expect.stringContaining(text)))
  expect(page.textContent).toContain("Row 1 is the first row of data.")
  expect(page.querySelectorAll("ul img").length).toBe(0)
})

test("a test without mix-ups says so", async () => {
  await testModel(getResult(["a", "b"], [["a", "a", 1], ["b", "b", 1]]))
  expect(page.textContent).toContain("Nothing: all the pictures got their right class.")
  expect(page.querySelectorAll("ol").length).toBe(0)
  expect(headline()).toStrictEqual(["2 pictures of 2 classes, from the file photos.zip.", "2 of 2 right (100%)"])
})

test("the table of all classes names the class of every row and column", async () => {
  await testModel(PETS)
  const matrix = section("All classes")
  const rows = Array.from(matrix.querySelectorAll("tr")).map(row => Array.from(row.children).map(cell => [cell.tagName, cell.getAttribute("scope"), cell.textContent]))
  expect(rows).toStrictEqual([
    ["True class", "cats", "dogs", "seals", "Right answers"].map(name => ["TH", "col", name]),
    [["TH", "row", "cats"], ["TD", null, "8"], ["TD", null, "1"], ["TD", null, "1"], ["TD", null, "8 of 10"]],
    [["TH", "row", "dogs"], ["TD", null, "0"], ["TD", null, "3"], ["TD", null, "2"], ["TD", null, "3 of 5"]],
    [["TH", "row", "seals"], ["TD", null, "0"], ["TD", null, "0"], ["TD", null, "0"], ["TD", null, "none"]],
  ])
  const box = matrix.querySelector("[role=region]")!
  expect([box.getAttribute("tabindex"), box.getAttribute("aria-label")]).toStrictEqual(["0", "All classes (confusion matrix)"])
})

test("the scores for experts say what they measure, with the mean over the classes if these differ in size", async () => {
  await testModel(PETS)
  const scores = () => Object.fromEntries(Array.from(section("Scores for experts").querySelectorAll("dt")).map(dt => [dt.textContent, dt.nextElementSibling!.textContent]))
  expect(Object.keys(scores())).toStrictEqual(["Balanced accuracy: 70%", "Brier score: 0.123", "Brier skill score: 0.877", "Expected calibration error: 0.046"])
  expect(scores()["Brier score: 0.123"]).toContain("0 is best and 2 is worst")

  await testModel(getResult(["a", "b"], [["a", "a", 1], ["b", "b", 1]]))
  expect(Object.keys(scores())).not.toContain("Balanced accuracy: 100%")
})

test("a refusal of the server is shown at the files", async () => {
  answer = {errors: [{message: "'photos.zip' has no pictures."}]}
  await open()
  await select("photos.zip")
  await click("Test the Model")
  const input = page.querySelector("#loadSampleFiles")!
  expect(document.getElementById(input.getAttribute("aria-describedby")!)!.textContent).toBe("'photos.zip' has no pictures.")
  expect(button("Test the Model").disabled).toBe(false)
  expect(page.textContent).not.toContain("right (")
})

test("the result disappears with other files, another model, or a new model under the same name", async () => {
  const isShown = () => page.textContent!.includes("11 of 15 right")
  await testModel(PETS)
  expect(isShown()).toBe(true)
  await select("more.zip")
  expect(isShown()).toBe(false)

  await click("Test the Model")
  expect(isShown()).toBe(true)
  await settle(() => page.querySelector<HTMLButtonElement>("[aria-label='Remove more.zip']")!.click())
  expect(isShown()).toBe(false)

  await click("Test the Model")
  expect(isShown()).toBe(true)
  summary = {...summary, lastModified: 2}
  await settle(() => queryClient.invalidateQueries())
  expect(isShown()).toBe(false)
  expect(button("Test the Model").disabled).toBe(true)
})

test("the result of a test does not appear if the files change while it runs", async () => {
  let finish: (response: Response) => void
  answer = new Promise(resolve => { finish = resolve })
  await open()
  await select("photos.zip")
  await click("Test the Model")
  await select("more.zip")
  await settle(() => finish(new Response(JSON.stringify({data: {testModel: PETS}}))))
  expect(page.textContent).not.toContain("11 of 15 right")
  expect(button("Test the Model").disabled).toBe(false)
})

test.each([
  ["sound", "audio", "/api/render-sound/inference/7/0"],
  ["video", "img", "/api/render-image/inference/7/0?frame=all"],
])("a mix-up of a model on %s has a player or the frames", async (inputType, element, address) => {
  summary = {...summary, inputType}
  await testModel(getResult(["a", "b"], [["a", "b", 0.9]]))
  await settle(() => page.querySelector<HTMLButtonElement>("ol button")!.click())
  expect(page.querySelector(`ul ${element}`)!.getAttribute("src")).toMatch(new RegExp(`${address.replace("?", "[?]")}$`))
})

test("the pictures of a table are shown if the page shows its examples as images", async () => {
  summary = {...summary, inputType: null}
  await testModel(getResult(["0", "1"], repeat(1, "0", "1", 0.8), () => "a.pt"), "a.pt")
  await settle(() => page.querySelector<HTMLButtonElement>("ol button")!.click())
  await change(page.querySelector("select"), "Image")
  expect(page.querySelectorAll("ul img").length).toBe(1)
  expect(texts("ul li")[0]).toContain("Row 1 of a.pt")
  await change(page.querySelector("select"), "Tabular")
})
