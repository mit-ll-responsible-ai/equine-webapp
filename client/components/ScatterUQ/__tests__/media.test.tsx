// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { expect, test } from 'vitest'

import { InputType } from "@/graphql/generated"
import { DATA_TYPE_OF_INPUTS } from "@/utils/dataTypeOfInputs"
import { render } from "@/utils/__tests__/render"

import RenderInput from "../RenderInput"

test.each([
  [InputType.Picture, "IMG", "/picture/3"],
  [InputType.Video, "IMG", "/picture/3?frame=all"],
  [InputType.Sound, "AUDIO", "/picture/3"],
])("a model that reads a %s shows its inputs with %s", async (inputType, tag, src) => {
  const getSrc = (dataIndex: number) => `/picture/${dataIndex}`
  const page = await render(<>
    <RenderInput dataIndex={3} getInferenceSampleImageSrc={getSrc} inputDataType={DATA_TYPE_OF_INPUTS[inputType]}/>
    <RenderInput dataIndex={3} getSupportExampleImageSrc={getSrc} inputDataType={DATA_TYPE_OF_INPUTS[inputType]}/>
  </>)
  const elements = Array.from(page.querySelectorAll("audio, img"))
  expect(elements.map(e => [e.tagName, e.getAttribute("src")])).toStrictEqual([[tag, src], [tag, src]])
  expect(elements.map(e => e.getAttribute("alt") ?? e.getAttribute("aria-label"))).toStrictEqual([expect.stringContaining("inference sample"), expect.stringContaining("support example")])
})
