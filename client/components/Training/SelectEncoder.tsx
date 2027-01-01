// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import React, { useState } from "react"

import Button from 'react-bootstrap/Button'
import Form from 'react-bootstrap/Form'
import Spinner from 'react-bootstrap/Spinner'
import { useMutation, useQueryClient } from "@tanstack/react-query"

import InputError from "@/components/Input/InputError"
import { EncodersQuery, InputType, UploadEncoderDocument, UploadEncoderMutation, UploadEncoderMutationVariables } from "@/graphql/generated"
import graphqlMultipartFormFetcher from "@/utils/graphqlMultipartFormFetcher"

import { INPUTS } from "./LabeledDataFormat"

export const OWN_ENCODER = "." //the value of the option to upload an encoder, which the server does not take as a name

type Props = {
  encoder: string, //the name of an encoder or OWN_ENCODER
  encoders: EncodersQuery["encoders"], //those that can read the training data
  error?: string,
  inputType: InputType, //what the training data is
  setEncoder: (encoder: string) => void,
}

/** Lets the user choose the encoder that reads the training data, or upload one */
export default function SelectEncoder({encoder, encoders, error, inputType, setEncoder}: Props) {
  const isPublic = encoder.includes("/") //the names at huggingface.co have an owner
  return (
    <>
      <Form.Group controlId="encoder">
        <Form.Label>Encoder</Form.Label>
        <Form.Select aria-describedby="encoderHelp encoderError" isInvalid={Boolean(error)} onChange={e => setEncoder(e.target.value)} value={encoder}>
          {encoders.map(({name, title}) => <option key={name} value={name}>{title}</option>)}
          <option value={OWN_ENCODER}>My own encoder...</option>
        </Form.Select>
        <InputError error={error} id="encoderError"/>
        <Form.Text id="encoderHelp">
          An encoder is a network that has already learned from many {INPUTS[inputType].name}. It turns each one into numbers, and your model learns from these. The training does not change the encoder. A larger encoder can make the model more accurate, and takes longer.
          {isPublic && " The server downloads this one from huggingface.co when it is first used."}
        </Form.Text>
      </Form.Group>
      {encoder===OWN_ENCODER && <UploadEncoder inputType={inputType} setEncoder={setEncoder}/>}
    </>
  )
}

function UploadEncoder({inputType, setEncoder}: Pick<Props, "inputType" | "setEncoder">) {
  const [name, setName] = useState<string>("")
  const [files, setFiles] = useState<File[]>([])
  const queryClient = useQueryClient()
  const {error, isLoading, mutate:upload} = useMutation<unknown, Error>({
    mutationFn: async () => {
      const {uploadEncoder: {inputTypes}} = await graphqlMultipartFormFetcher<UploadEncoderMutation, UploadEncoderMutationVariables>(UploadEncoderDocument, {files, name})()
      await queryClient.invalidateQueries(["Encoders"])
      if(!inputTypes.includes(inputType)) {
        throw new Error(`The server has the encoder ${name.trim()} now, but it reads ${inputTypes.map(type => INPUTS[type].name).join(" and ")}, and your data is ${INPUTS[inputType].name}. Upload another one, or choose other data at the top of this page.`)
      }
    },
    onSuccess: () => setEncoder(name.trim()),
  })

  return (
    <fieldset className="box" disabled={isLoading}>
      <p>Select three files of the encoder together: config.json, preprocessor_config.json, and its weights, which are in model.safetensors or pytorch_model.bin. An encoder at huggingface.co has them on its page under Files. The server tries the encoder and says what is wrong if it cannot use it.</p>
      <Form.Group controlId="encoderName">
        <Form.Label>Name of the Encoder</Form.Label>
        <Form.Control onChange={e => setName(e.target.value)} type="text" value={name}/>
      </Form.Group>
      <br/>
      <Form.Group controlId="encoderFiles">
        <Form.Label>Its Files</Form.Label>
        <Form.Control accept=".bin,.json,.safetensors" multiple onChange={e => setFiles(Array.from((e.target as HTMLInputElement).files ?? []))} type="file"/>
      </Form.Group>
      <br/>
      <Button disabled={name.trim()==="" || files.length===0} onClick={() => upload()} variant="secondary">
        {isLoading ? <><Spinner aria-hidden size="sm"/> Uploading and trying it...</> : "Upload Encoder"}
      </Button>
      <InputError error={error?.message}/>
    </fieldset>
  )
}
