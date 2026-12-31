// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { act } from "react-dom/test-utils"
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import getOutlierScoreText from "@/utils/getOutlierScoreText"
import { change, render } from "@/utils/__tests__/render"

import Training from "../Training"

let page: HTMLElement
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

  page = await render(<Training/>)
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
})

test.each([
  ["sampleFilenames", "loadSampleFiles", () => Array.from(page.querySelectorAll("button")).find(b => b.ariaLabel==="Remove data.csv")?.click()],
  ["newModelName", "newModelName", () => change(field("newModelName"), "Another name")],
  ["hiddenSizes", "hiddenSizes", () => change(field("hiddenSizes"), "8")],
])("a refusal of %s is explained beside its field until the field changes", async (argument, id, changeField) => {
  await startTraining()
  await settle(() => answer({errors: [{message: "Refused. Change it.", extensions: {argument}}]}))
  expect(getDescriptions(id)).toContain("Refused. Change it.")
  expect(page.querySelectorAll("[role=alert]").length).toBe(1)
  expect(field(id)?.getAttribute("aria-invalid")).toBe("true")
  expect(document.activeElement).toBe(field(id))
  expect(start().disabled).toBe(false)

  await settle(changeField)
  expect(page.querySelector("[role=alert]")).toBe(null)
  expect(field(id)?.getAttribute("aria-invalid")).not.toBe("true")
})

test("another error is explained at the button", async () => {
  await startTraining()
  await settle(() => answer({errors: [{message: "The training stopped."}]}))
  expect(start().parentElement?.querySelector("[role=alert]")?.textContent).toBe("The training stopped.")
  expect(document.activeElement).toBe(start())
})

test("a trained model comes with its training time and EQUINE's remarks", async () => {
  vi.useFakeTimers({toFake: ["Date"]})
  await startTraining()
  vi.setSystemTime(Date.now() + 130000)
  await settle(() => answer({data: {startTraining: {success: true, warnings: ["The temperature stays at 1."]}}}))
  expect(page.textContent).toContain("The training took 2m 10s.")
  expect(Array.from(page.querySelectorAll("li")).map(li => li.textContent)).toStrictEqual(["The temperature stays at 1."])
})
