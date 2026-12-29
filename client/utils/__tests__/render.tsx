// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { createRoot } from "react-dom/client"
import { act } from "react-dom/test-utils"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { Provider } from "react-redux"

import store from "@/redux/store"

// @ts-ignore
globalThis.IS_REACT_ACT_ENVIRONMENT = true

/** Render an element in the page with the providers of _app.tsx */
export async function render(element: JSX.Element, queryClient = new QueryClient()) {
  const container = document.body.appendChild(document.createElement("div"))
  await act(async () => createRoot(container).render(
    <QueryClientProvider client={queryClient}>
      <Provider store={store}>{element}</Provider>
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
