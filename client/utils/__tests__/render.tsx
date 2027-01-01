// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { Root, createRoot } from "react-dom/client"
import { act } from "react-dom/test-utils"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { Provider } from "react-redux"
import { afterEach, vi } from "vitest"

import TrainingProvider from "@/components/Training/TrainingProvider"
import store from "@/redux/store"

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } //elements keep their initial size
globalThis.matchMedia ??= () => Object.assign(new EventTarget(), {matches: false}) as MediaQueryList //the system uses light colors
Element.prototype.scrollIntoView = () => {} //jsdom has none

let root: Root | undefined

afterEach(async () => act(async () => root?.unmount()))

/** Render an element in the page with the providers of _app.tsx, in place of the element before */
export async function render(element: JSX.Element, queryClient = new QueryClient()) {
  await act(async () => root?.unmount())
  const container = document.createElement("div")
  container.id = "app"
  document.body.replaceChildren(container)
  const newRoot = root = createRoot(container)
  await act(async () => newRoot.render(
    <QueryClientProvider client={queryClient}>
      <Provider store={store}><TrainingProvider>{element}</TrainingProvider></Provider>
    </QueryClientProvider>
  ))
  return container
}

/** Give an input or select a new value the way a user does */
export async function change(element: Element | null, value: string) {
  const [prototype, event] = element instanceof HTMLSelectElement ? [HTMLSelectElement.prototype, "change"] : [HTMLInputElement.prototype, "input"]
  await act(async () => {
    Object.getOwnPropertyDescriptor(prototype, "value")?.set?.call(element, value)
    element?.dispatchEvent(new Event(event, {bubbles: true}))
  })
}
