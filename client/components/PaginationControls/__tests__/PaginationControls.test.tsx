// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { act } from "react-dom/test-utils"
import { expect, test } from 'vitest'
import { getCoreRowModel, getPaginationRowModel, useReactTable } from "@tanstack/react-table"

import { change, render } from "@/utils/__tests__/render"

import { PaginationControls } from "../PaginationControls"

const DATA = Array.from({length: 60}, (_, i) => i)

function SixPages() {
  const table = useReactTable({data: DATA, columns: [], getCoreRowModel: getCoreRowModel(), getPaginationRowModel: getPaginationRowModel()})
  return <PaginationControls numRows={DATA.length} table={table}/>
}

test("the page number follows the page and stays within the pages", async () => {
  const page = await render(<SixPages/>)
  const input = page.querySelector<HTMLInputElement>("input[aria-label='Page number']")!
  const click = (text: string) => act(async () => Array.from(page.querySelectorAll("button")).find(b => b.textContent===text)?.click())

  await click("Next")
  expect([input.value, page.querySelector("strong")?.textContent]).toStrictEqual(["2", "2 of 6"])
  await change(input, "99")
  expect([input.value, page.querySelector("strong")?.textContent]).toStrictEqual(["6", "6 of 6"])
  await change(input, "0")
  expect([input.value, page.querySelector("strong")?.textContent]).toStrictEqual(["1", "1 of 6"])
  await change(input, "")
  expect([input.value, page.querySelector("strong")?.textContent]).toStrictEqual(["", "1 of 6"])
  await act(async () => { input.focus(); input.blur() })
  expect(input.value).toBe("1")
})
