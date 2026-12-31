// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { useState } from "react"
import { act } from "react-dom/test-utils"
import Router, { NextRouter } from "next/router"
import { RouterContext } from "next/dist/shared/lib/router-context.shared-runtime"
import { expect, test } from 'vitest'

import UiSettingsWrapper from "@/components/UiSettingsWrapper"
import store from "@/redux/store"
import { setTheme } from "@/redux/uiSettings"
import { render } from "@/utils/__tests__/render"
import { renderWithRouter } from "@/utils/__tests__/renderWithRouter"

import Navigation from "../Navigation"

const frame = <><Navigation/><main id="content" tabIndex={-1}/></>
const click = (page: Element, name: string) => act(async () => Array.from(page.querySelectorAll<HTMLElement>("a, button")).find(e => e.textContent === name)!.click())

test("the first link skips to the content and keeps the address, which names a sample", async () => {
  const page = await renderWithRouter(frame, "/dashboard#run=1&sample=5")
  const link = page.querySelector<HTMLElement>("a, button")!
  expect(link.textContent).toBe("Skip to the content")
  await act(async () => link.click())
  expect([document.activeElement!.id, location.hash]).toStrictEqual(["content", "#run=1&sample=5"])
})

test("the navigation names each page, and marks only the current one", async () => {
  const page = await renderWithRouter(frame, "/models?modelName=A.eq")
  const links = Array.from(page.querySelectorAll("nav[aria-label=Main] li a"))
  expect(links.map(l => [l.textContent, l.getAttribute("href")])).toStrictEqual([
    ["Home", "/"], ["Dashboard", "/dashboard"], ["Models", "/models"], ["Training", "/training"], ["Demo", "/demo"], ["Settings", "/settings"],
    ["GitHub (opens a new tab)", "https://github.com/mit-ll-responsible-ai/equine-webapp"],
  ])
  expect(links.filter(l => l.getAttribute("aria-current") === "page").map(l => l.textContent)).toStrictEqual(["Models"])
})

test("one button opens and closes the menu of a phone, and a link in it moves on to the content", async () => {
  const page = await renderWithRouter(frame, "/dashboard#run=1&sample=5")
  const button = page.querySelector("button[aria-label=Menu]")!
  const isOpen = () => button.getAttribute("aria-expanded")
  expect(page.querySelector(`#${button.getAttribute("aria-controls")}`)!.textContent).toContain("Home")
  expect(isOpen()).toBe("false")
  await click(page, "Menu")
  expect(isOpen()).toBe("true")
  await click(page, "Menu")
  expect(isOpen()).toBe("false")
  await click(page, "Menu")
  await click(page, "Dashboard")
  expect([isOpen(), document.activeElement!.id]).toStrictEqual(["false", "content"])
})

test("the menu of a phone closes when any link opens another page", async () => {
  const page = await renderWithRouter(frame, "/dashboard")
  const isOpen = () => page.querySelector("button[aria-label=Menu]")!.getAttribute("aria-expanded")
  await click(page, "Menu")
  expect(isOpen()).toBe("true")
  await act(async () => { Router.events.emit("routeChangeStart") })
  expect(isOpen()).toBe("false")
})

test("a button changes between light and dark colors", async () => {
  store.dispatch(setTheme("system"))
  const page = await renderWithRouter(<UiSettingsWrapper>{frame}</UiSettingsWrapper>, "/")
  for(const theme of ["dark", "light"]) {
    await click(page, "Dark colorsLight colors")
    expect([document.documentElement.dataset.bsTheme, localStorage.getItem("darkMode")]).toStrictEqual([theme, theme])
  }
})

test("another page starts at its top, and another sample of the same page does not", async () => {
  let goTo: (address: string) => void = () => {}
  function Page() {
    const [asPath, setAsPath] = useState("/dashboard")
    goTo = setAsPath
    return <RouterContext.Provider value={{asPath, pathname: asPath.split("#")[0]} as NextRouter}>{frame}</RouterContext.Provider>
  }
  const page = await render(<Page/>)
  page.scrollTop = 300
  await act(async () => goTo("/dashboard#run=1&sample=5"))
  expect(page.scrollTop).toBe(300)
  await act(async () => goTo("/training"))
  expect(page.scrollTop).toBe(0)
})
