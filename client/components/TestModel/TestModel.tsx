// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { useState } from "react"
import { useMutation } from "@tanstack/react-query"
import Button from "react-bootstrap/Button"
import Spinner from "react-bootstrap/Spinner"

import LabeledDataFormat from "@/components/Training/LabeledDataFormat"
import UploadSampleFiles from "@/components/UploadSampleFiles/UploadSampleFiles"
import { InputType, TestModelDocument, TestModelMutation, TestModelMutationVariables, fetcher } from "@/graphql/generated"
import type { InputDataType } from "@/redux/inferenceSettings"
import uploadModelAndSampleFiles from "@/utils/uploadModelAndSampleFiles"

import TestResult from "./TestResult"

type Props = {
  inputDataType: InputDataType, //how the page shows the examples of the model
  inputType: InputType, //what the model reads
  modelName: string,
  modelType: string,
}

/** A form for labeled files, and how often the model is right about them. Its state belongs to one model: give each model its own key */
export default function TestModel({inputDataType, inputType, modelName, modelType}: Props) {
  const [sampleFiles, setSampleFiles] = useState<File[]>([])
  const filenames = sampleFiles.map(({name}) => name)

  const {data: result, error, isLoading, mutate: test, reset} = useMutation<TestModelMutation["testModel"], Error>({
    mutationFn: async () => {
      await uploadModelAndSampleFiles(null, sampleFiles)
      return (await fetcher<TestModelMutation, TestModelMutationVariables>(TestModelDocument, {filenames, modelName})()).testModel
    },
  })

  return (
    <div className="box">
      <h2>Test This Model</h2>
      <p>Find out how often the model is right: upload labeled files that it was not trained on, because on its training files it would look better than it is.</p>
      <p>
        <LabeledDataFormat inputType={inputType}/>{" "}
        {inputType === InputType.Table ? "Use the same columns in the same order and with the same scales as in the training files." : "Name the folders as in the training files."}
      </p>

      <UploadSampleFiles
        error={error?.message}
        sampleFiles={sampleFiles}
        setSampleFiles={sampleFiles => {
          reset()
          setSampleFiles(sampleFiles)
        }}
        title="Select Labeled Test Files"
      />
      <Button className="my-3" disabled={sampleFiles.length === 0 || isLoading} onClick={() => test()}>{isLoading ? "Testing..." : "Test the Model"}</Button>

      <div role="status">
        {isLoading && <><Spinner aria-hidden size="sm"/> Uploading the files and testing the model...</>}
        {result && <span className="visually-hidden">The test is done. The result is below.</span>}
      </div>
      {result && <TestResult filenames={filenames} inputDataType={inputDataType} inputType={inputType} modelType={modelType} result={result}/>}
    </div>
  )
}
