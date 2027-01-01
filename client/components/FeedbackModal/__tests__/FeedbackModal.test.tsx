// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { act } from "react-dom/test-utils"
import { expect, test } from 'vitest'

import { showModal } from "@/redux/modal"
import store from "@/redux/store"
import { render } from "@/utils/__tests__/render"

import FeedbackModal from "../FeedbackModal"

test.each([true, false])("Escape and the close button work only if the dialog can be closed: %s", async (canClose) => {
  await render(<FeedbackModal/>)
  await act(async () => store.dispatch(showModal({canClose, header: "Training..."})))
  const dialog = document.querySelector("[role=dialog]")!

  expect(document.getElementById(dialog.getAttribute("aria-labelledby")!)?.textContent).toBe("Training...")
  expect(dialog.querySelector(".btn-close") !== null).toBe(canClose)
  await act(async () => dialog.dispatchEvent(new KeyboardEvent("keydown", {bubbles: true, cancelable: true, code: "Escape", key: "Escape"})))
  expect(store.getState().modal.show).toBe(!canClose)
})
