// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import Button from "react-bootstrap/Button"

import { closeModal, ShowModalArgsType } from "@/redux/modal"
import store from "@/redux/store"

import { GraphqlError } from "./graphqlFetcher"

/**
 * @param error       why the server did not take a new model
 * @param modelName   the name of the model
 * @param replace     sends the request again, to replace the model on the server
 * @param renameIt    how the user gives the new model another name
 * @returns           a question for showModal if the server has another model of this name, else undefined
 */
export default function getReplaceQuestion(error: unknown, modelName: string, replace: () => void, renameIt="rename your file and upload it again"): ShowModalArgsType | undefined {
  if(!(error instanceof GraphqlError && error.argument === "replace")) return undefined
  const close = () => store.dispatch(closeModal())
  return {
    body: `The server already has another model named ${modelName}. If you replace it, the old model and its results in this browser are gone for good. To keep both, close this message, ${renameIt}.`,
    canClose: true,
    footer: <>
      <Button onClick={close} variant="secondary">Keep the Old Model</Button>
      <Button onClick={() => { close(); replace() }} variant="danger">Replace It</Button>
    </>,
    header: "Replace the Model on the Server?",
  }
}
