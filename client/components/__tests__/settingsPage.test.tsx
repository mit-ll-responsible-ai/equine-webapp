// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
// @vitest-environment node
import { renderToString } from "react-dom/server"
import { Provider } from "react-redux"
import { expect, test } from "vitest"

import SettingsPage from "@/pages/settings"
import store from "@/redux/store"

test("the build writes no field with a setting that only the browser knows", () => {
  expect(renderToString(<Provider store={store}><SettingsPage/></Provider>)).not.toMatch(/<(input|select|textarea)/)
})
