// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import Button from "react-bootstrap/Button"

import { closeModal, ShowModalArgsType } from "@/redux/modal"
import store from "@/redux/store"

import { GraphqlError } from "./graphqlFetcher"

/**
 * @param error      why an upload of a model failed
 * @param modelName  the name of the model
 * @param replace    uploads the model again in place of the one on the server
 * @returns          a question for showModal if the server has another model of this name, else undefined
 */
export default function getReplaceQuestion(error: unknown, modelName: string, replace: () => void): ShowModalArgsType | undefined {
  if(!(error instanceof GraphqlError && error.argument === "replace")) return undefined
  const close = () => store.dispatch(closeModal())
  return {
    body: `The server already has another model named ${modelName}. If you replace it, the old model and its results in this browser are gone for good. To keep both, close this message, rename your file and upload it again.`,
    canClose: true,
    footer: <>
      <Button onClick={close} variant="secondary">Keep the Old Model</Button>
      <Button onClick={() => { close(); replace() }} variant="danger">Replace It</Button>
    </>,
    header: "Replace the Model on the Server?",
  }
}
