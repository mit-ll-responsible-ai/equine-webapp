// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { act } from "react-dom/test-utils"
import { beforeEach, expect, test, vi } from 'vitest'

import Settings from "@/components/Settings/Settings"
import UiSettingsWrapper from "@/components/UiSettingsWrapper"
import Document from "@/pages/_document"
import store from "@/redux/store"
import { setTheme, setupInitialState } from "@/redux/uiSettings"
import { render } from "@/utils/__tests__/render"
import { THEME_SCRIPT } from "@/utils/theme"

let system: EventTarget & {matches: boolean}
beforeEach(() => {
  system = Object.assign(new EventTarget(), {matches: false})
  vi.stubGlobal("matchMedia", () => system)
})

const pageTheme = () => document.documentElement.dataset.bsTheme
const setSystem = (isDark: boolean) => act(async () => {
  system.matches = isDark
  system.dispatchEvent(new Event("change"))
})

test.each([
  [undefined, false, "light"],
  [undefined, true, "dark"],
  ["system", true, "dark"],
  ["dark", false, "dark"],
  ["light", true, "light"],
  ["true", false, "dark"], //earlier versions stored this when the user chose dark mode,
  ["false", true, "dark"], //and this without a choice
])("with %s in the browser, and a dark system: %s, the page is %s before and after the app runs", async (stored, isSystemDark, expected) => {
  localStorage.clear()
  if(stored) localStorage.setItem("darkMode", stored)
  system.matches = isSystemDark

  delete document.documentElement.dataset.bsTheme
  new Function(THEME_SCRIPT)()
  expect(pageTheme()).toBe(expected)

  delete document.documentElement.dataset.bsTheme
  store.dispatch(setTheme(setupInitialState().theme))
  await render(<UiSettingsWrapper><p/></UiSettingsWrapper>)
  expect(pageTheme()).toBe(expected)
})

test("the head of each page has the script that sets the theme", () => {
  const [head] = Document().props.children
  expect(head.props.children.props.dangerouslySetInnerHTML.__html).toBe(THEME_SCRIPT)
})

test("the page follows the system until the user chooses a theme, which the browser stores", async () => {
  store.dispatch(setTheme("system"))
  const page = await render(<UiSettingsWrapper><Settings/></UiSettingsWrapper>)
  const choose = (name: string) => act(async () => Array.from(page.querySelectorAll("label")).find(l => l.textContent === name)!.click())
  const chosen = () => page.querySelector("input[type=radio]:checked")!.closest("div")!.textContent

  expect([page.querySelector("legend")!.textContent, chosen(), pageTheme()]).toStrictEqual(["Colors", "Same as the system", "light"])
  await setSystem(true)
  expect(pageTheme()).toBe("dark")

  await choose("Light")
  expect([chosen(), pageTheme(), localStorage.getItem("darkMode")]).toStrictEqual(["Light", "light", "light"])
  await setSystem(false)
  await setSystem(true)
  expect(pageTheme()).toBe("light")

  await choose("Same as the system")
  expect([pageTheme(), setupInitialState().theme]).toStrictEqual(["dark", "system"])
})
