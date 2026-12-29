// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { useState } from "react"
import { act } from "react-dom/test-utils"
import { beforeEach, expect, test, vi } from 'vitest'

import useRefresh from "@/hooks/useRefresh"
import { render } from "@/utils/__tests__/render"

import SelectOrUploadModel from "../SelectOrUploadModel"

const router = {query: {}}
vi.mock("next/router", () => ({useRouter: () => router}))

let models: string[]
beforeEach(() => {
  models = ["A.eq", "B.eq", "A&B #2 50%.eq"]
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify({data: {models: models.map(name => ({name, lastModified: 0}))}})))
})

function Picker({lastModel}:{lastModel: string}) {
  const [modelName, setModelName] = useState(lastModel)
  const refresh = useRefresh()
  return <>
    <button id="refresh" onClick={() => refresh()}/>
    <SelectOrUploadModel modelName={modelName} setModelName={setModelName} setUploadModelFile={() => {}} uploadModelFile={null} title="Model"/>
  </>
}

test.each([
  ["the first model", "", {}, "A.eq"],
  ["the model that was used last", "B.eq", {}, "B.eq"],
  ["the first model if the last one is not on the server", "Gone.eq", {}, "A.eq"],
  ["the model of the link", "B.eq", {modelName: "A&B #2 50%.eq"}, "A&B #2 50%.eq"],
])("selects %s", async (_, lastModel, query, expected) => {
  router.query = query
  const page = await render(<Picker lastModel={lastModel}/>)
  await vi.waitFor(() => expect(page.querySelector("select")?.value).toBe(expected))
})

test("offers a model that was added since the last visit, and keeps the choice to upload one", async () => {
  router.query = {}
  const page = await render(<Picker lastModel="custom"/>)
  await vi.waitFor(() => expect(page.querySelectorAll("option").length).toBe(4))

  models.unshift("New.eq")
  await act(async () => page.querySelector<HTMLButtonElement>("#refresh")?.click())
  await vi.waitFor(() => expect(page.querySelectorAll("option").length).toBe(5))
  expect(page.querySelector("select")?.value).toBe("custom")
})
