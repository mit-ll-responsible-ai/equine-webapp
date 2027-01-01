// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { useEffect, useState } from "react"
import { act } from "react-dom/test-utils"
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import getOutlierScoreText from "@/utils/getOutlierScoreText"
import { change, render } from "@/utils/__tests__/render"

import FeedbackModal from "@/components/FeedbackModal/FeedbackModal"

import Training from "../Training"
import TrainingNotice from "../TrainingNotice"

let page: HTMLElement
let setIsLeft: (isLeft: boolean) => void //leaves the training page or goes back to it
function App() {
  const [isLeft, set] = useState(false)
  useEffect(() => { setIsLeft = set }, [])
  return <>{isLeft ? "Another page" : <Training/>}<TrainingNotice/><FeedbackModal/></>
}
let sent: {[name: string]: unknown}[] //the variables of the training requests
let answer: (response: object) => void //ends the training with the server's response
const start = () => page.querySelector<HTMLButtonElement>("#submitButtonContainer button, [id*=submitButtonContainer] button")!
const field = (id: string) => page.querySelector("#" + id)

beforeEach(async () => {
  sent = []
  vi.stubGlobal("fetch", async (_: string, {body}: {body: FormData}) => {
    const {query, variables} = JSON.parse(body.get("operations") as string)
    if(!query.includes("StartTraining")) return new Response(JSON.stringify({data: {uploadFile: {success: true}}}))
    sent.push(variables)
    return new Promise(resolve => {
      answer = response => resolve(new Response(JSON.stringify(response)))
    })
  })

  page = await render(<App/>)
  const input = page.querySelector<HTMLInputElement>("input[type=file]")!
  Object.defineProperty(input, "files", {value: [new File(["a,label"], "data.csv")]})
  await act(async () => input.dispatchEvent(new Event("change", {bubbles: true})))
})

afterEach(() => vi.useRealTimers())

/** Do something and wait until the page shows what comes of it */
const settle = (action: () => void) => act(async () => {
  action()
  await new Promise(resolve => setTimeout(resolve, 20))
})

/** Start a training and wait until the server has the request */
async function startTraining() {
  await settle(() => start().click())
  expect(sent.length).toBe(1)
}

const notice = () => page.querySelector("[id*=trainingNotice]")
const clickIn = (element: Element | null, text: string) => settle(() => (
  Array.from(element?.querySelectorAll("button") ?? []).find(b => (b.ariaLabel ?? b.textContent)===text)?.click()
))

/** The texts that describe a field to a screen reader */
const getDescriptions = (id: string) => (
  field(id)?.getAttribute("aria-describedby")?.split(" ").map(id => document.getElementById(id)?.textContent)
)

test.each([
  ["episodes", "0"], ["episodes", "-5"], ["episodes", "1.5"], ["episodes", "many"],
  ["supportSize", "0"], ["supportSize", "2147483648"], ["hiddenSizes", "64, x"], ["hiddenSizes", "2147483648"], ["hiddenSizes", Array(65).fill(4).join()], ["newModelName", " "],
])("a wrong value stops the training: %s %s", async (id, value) => {
  expect(start().disabled).toBe(false)
  await change(field(id), value)
  expect(start().disabled).toBe(true)
})

test("the form explains the outlier score of the model type", async () => {
  const help = () => document.getElementById(field("trainModelType")!.getAttribute("aria-describedby")!)?.textContent
  expect(help()).toBe(getOutlierScoreText("EquineProtonet"))
  await change(field("trainModelType"), "EquineGP")
  expect(help()).toBe(getOutlierScoreText("EquineGP"))
})

test("a protonet needs a support size of 2", async () => {
  await change(field("supportSize"), "1")
  expect(start().disabled).toBe(true)
  await change(field("trainModelType"), "EquineGP")
  expect(start().disabled).toBe(false)
})

test("a custom embedding needs a dimension, of at least 3 for a Gaussian process", async () => {
  await act(async () => Array.from(page.querySelectorAll("button")).find(b => b.textContent==="Custom")?.click())
  expect(start().disabled).toBe(true)
  await change(field("embOutDim"), "2")
  expect(start().disabled).toBe(false)
  await change(field("trainModelType"), "EquineGP")
  expect(start().disabled).toBe(true)
})

test.each([
  ["empty numbers leave the choice to the server", "", undefined],
  ["numbers are sent", "12", 12],
])("%s, and a second start is not possible", async (_, text, number) => {
  await change(field("episodes"), text)
  await change(field("supportSize"), text)
  await startTraining()
  expect(sent[0]).toMatchObject({embOutDim: 0, sampleFilenames: ["data.csv"], trainModelType: "EquineProtonet"})
  expect([sent[0].episodes, sent[0].supportSize]).toStrictEqual([number, number])
  await vi.waitFor(() => expect(start().disabled).toBe(true))
})

test("an error is announced and describes its field", async () => {
  expect([field("supportSize")?.getAttribute("aria-invalid"), getDescriptions("supportSize")?.length]).toStrictEqual(["false", 1])
  await change(field("supportSize"), "0")
  const error = "Support Size must be a whole number from 2 to 2147483647"
  expect(page.querySelector("[role=alert]")?.textContent).toBe(error)
  expect(field("supportSize")?.getAttribute("aria-invalid")).toBe("true")
  expect(getDescriptions("supportSize")).toStrictEqual([expect.stringContaining("The model keeps"), error])
})

test("a running training shows its name and time, and nothing can be changed", async () => {
  vi.useFakeTimers({toFake: ["Date", "setInterval", "clearInterval"]})
  const scroll = vi.spyOn(Element.prototype, "scrollIntoView")
  expect(page.querySelector("[role=status]")?.textContent).toBe("")
  await startTraining()
  expect(page.querySelector("[role=status]")?.textContent?.trim()).toBe("Training My New Model")
  expect(scroll.mock.contexts).toStrictEqual([start()])
  expect(field("newModelName")?.closest("fieldset")?.disabled).toBe(true)
  await act(async () => vi.advanceTimersByTime(65000))
  expect(page.textContent).toContain("1m 5s so far")
  expect(page.querySelector("[role=status]")?.textContent?.trim()).toBe("Training My New Model") //the seconds are not announced

  await settle(() => setIsLeft(true))
  await act(async () => vi.advanceTimersByTime(5000))
  await settle(() => setIsLeft(false))
  expect(page.querySelector("[role=status]")?.textContent?.trim()).toBe("Training My New Model")
  expect(page.textContent).toContain("1m 10s so far")
})

test("the tab is needed until the files are uploaded, and the page not at all", async () => {
  let finishUpload = () => {}
  const answerRequest = fetch
  vi.stubGlobal("fetch", async (url: string, init: {body: FormData}) => {
    await new Promise<void>(resolve => { finishUpload = resolve })
    return answerRequest(url, init as unknown as RequestInit)
  })
  await settle(() => start().click())
  expect(page.querySelector("[role=status]")?.textContent?.trim()).toBe("Uploading the files for My New Model")
  expect(page.textContent).toContain("Keep this tab open until the files are uploaded.")
  await settle(finishUpload)
  expect(page.querySelector("[role=status]")?.textContent?.trim()).toBe("Training My New Model")
  expect(page.textContent).toContain("You can use the other pages meanwhile")
  expect(Array.from(page.querySelectorAll("a")).find(a => a.textContent === "Models page")?.getAttribute("href")).toBe("/models")
  expect(page.textContent).toContain("If you close or reload this tab, the server still finishes the training")
})

const CHANGES:[string, () => Promise<void> | void][] = [
  ["newModelName", () => change(field("newModelName"), "Another name")],
  ["trainModelType", () => change(field("trainModelType"), "EquineGP")],
  ["episodes", () => change(field("episodes"), "5")],
  ["supportSize", () => change(field("supportSize"), "5")],
  ["embOutDim", () => clickIn(page, "Custom")],
  ["hiddenSizes", () => change(field("hiddenSizes"), "8")],
  ["activation", () => change(field("activation"), "tanh")],
  ["sampleFiles", () => clickIn(page, "Remove data.csv")],
]
test.each(
  [["sampleFilenames", "loadSampleFiles"], ["newModelName", "newModelName"], ["hiddenSizes", "hiddenSizes"]].flatMap(([argument, id]) =>
    CHANGES.map(([changed, changeForm]) => ({argument, changed, changeForm, id}))
  )
)("a refusal of $argument is explained beside its field until $changed changes", async ({argument, changeForm, id}) => {
  await startTraining()
  const scroll = vi.spyOn(Element.prototype, "scrollIntoView").mockClear()
  await settle(() => answer({errors: [{message: "Refused. Change it.", extensions: {argument}}]}))
  expect(getDescriptions(id)).toContain("Refused. Change it.")
  expect(page.querySelectorAll("[role=alert]").length).toBe(1)
  expect(field(id)?.getAttribute("aria-invalid")).toBe("true")
  expect(document.activeElement).toBe(field(id))
  expect(scroll.mock.contexts).toStrictEqual([field(id)])
  expect(start().disabled).toBe(false)

  await changeForm()
  expect(page.textContent).not.toContain("Refused.")
  expect(field(id)?.getAttribute("aria-invalid")).not.toBe("true")
})

test("another error is explained at the button", async () => {
  await startTraining()
  const scroll = vi.spyOn(Element.prototype, "scrollIntoView").mockClear()
  await settle(() => answer({errors: [{message: "The training stopped."}]}))
  expect(start().parentElement?.querySelector("[role=alert]")?.textContent).toBe("The training stopped.")
  expect(document.activeElement).toBe(start())
  expect(scroll.mock.contexts).toStrictEqual([start()])
})

test("a trained model comes with its training time and EQUINE's remarks", async () => {
  vi.useFakeTimers({toFake: ["Date"]})
  await startTraining()
  vi.setSystemTime(Date.now() + 130000)
  await settle(() => answer({data: {startTraining: {success: true, warnings: ["The temperature stays at 1."]}}}))
  expect(page.textContent).toContain("The training took 2m 10s.")
  expect(Array.from(page.querySelectorAll("li")).map(li => li.textContent)).toStrictEqual(["The temperature stays at 1."])
})

test.each([["the training page", false], ["another page", true]])("on %s, a question comes before a training replaces a model", async (_, leaves) => {
  const taken = {errors: [{message: "Taken", extensions: {argument: "replace"}}]}
  const question = /already has another model named My New Model\.eq\..* choose another name and start the training again\./
  await startTraining()
  await settle(() => setIsLeft(leaves))
  await settle(() => answer(taken))
  expect(document.querySelector("[role=dialog]")!.textContent).toMatch(question)
  await clickIn(document.querySelector("[role=dialog]"), "Keep the Old Model")
  expect([sent.length, notice(), page.textContent!.includes("Taken")]).toStrictEqual([1, null, false])

  await settle(() => setIsLeft(false))
  await settle(() => start().click())
  await settle(() => answer(taken))
  await vi.waitFor(() => expect(document.querySelectorAll("[role=dialog]").length).toBe(1))
  await clickIn(document.querySelector("[role=dialog]"), "Replace It")
  expect(sent.map(({replace}) => replace)).toStrictEqual([false, false, true])
  expect({...sent[2], replace: false}).toStrictEqual(sent[1])
  await settle(() => answer({data: {startTraining: {success: true, warnings: []}}}))
  expect(page.textContent).toContain("Trained Successfully!")
})

test("an error reaches another page, and the training page still has the form", async () => {
  await change(field("supportSize"), "3")
  await startTraining()
  await settle(() => setIsLeft(true))
  expect(notice()).toBe(null)
  await settle(() => answer({errors: [{message: "Refused. Change it.", extensions: {argument: "sampleFilenames"}}]}))
  expect(notice()?.textContent).toContain("My New Model.eq is not trained")
  expect(notice()?.textContent).toContain("Refused. Change it.")
  expect(notice()?.querySelector("a")?.getAttribute("href")).toBe("/training")

  await settle(() => setIsLeft(false))
  expect(notice()).toBe(null)
  expect(getDescriptions("loadSampleFiles")).toContain("Refused. Change it.")
  expect(page.textContent).toContain("data.csv")
  expect(field("supportSize")).toHaveProperty("value", "3")
})

test("a trained model reaches another page, and the training page still shows it", async () => {
  await startTraining()
  await settle(() => setIsLeft(true))
  await settle(() => answer({data: {startTraining: {success: true, warnings: ["The temperature stays at 1."]}}}))
  expect(notice()?.textContent).toContain("My New Model.eq is trained")
  expect(notice()?.textContent).toContain("EQUINE's remarks")
  await clickIn(notice(), "Close")
  expect(notice()).toBe(null)

  await settle(() => setIsLeft(false))
  expect(page.textContent).toContain("Trained Successfully!")
  expect(page.textContent).toContain("The temperature stays at 1.")
  await settle(() => setIsLeft(true))
  expect(notice()).toBe(null)

  await settle(() => setIsLeft(false))
  await clickIn(page, "Train Another Model ")
  expect(start().disabled).toBe(true) //the form is there again and has no files
})

test("the training page itself needs no notice", async () => {
  await startTraining()
  await settle(() => answer({errors: [{message: "The training stopped."}]}))
  expect(notice()).toBe(null)
})
