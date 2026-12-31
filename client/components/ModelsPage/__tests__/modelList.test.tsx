// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import React from "react"
import { createRoot } from "react-dom/client"
import { act } from "react-dom/test-utils"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { Provider } from "react-redux"
import { expect, test, vi } from 'vitest'

import SelectOrUploadModel from "@/components/SelectOrUploadModel/SelectOrUploadModel"
import store from "@/redux/store"

import ModelsPage from "../ModelsPage"

vi.mock("next/router", () => ({useRouter: () => ({query: {}})}))

test("the models page and the model picker share one model list", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify({data: {models: []}})))
  const queryClient = new QueryClient()

  await act(async () => createRoot(document.createElement("div")).render(
    <QueryClientProvider client={queryClient}>
      <Provider store={store}>
        <ModelsPage/>
        <SelectOrUploadModel modelName="" setModelName={() => {}} setUploadModelFile={() => {}} uploadModelFile={null} title="Model"/>
      </Provider>
    </QueryClientProvider>
  ))

  expect(queryClient.getQueryCache().getAll().length).toBe(1)
})
