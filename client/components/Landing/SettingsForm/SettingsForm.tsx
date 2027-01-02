// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT

import React, { useState } from "react"
import { useRouter } from "next/router"

import Button from 'react-bootstrap/Button'
import Row from 'react-bootstrap/Row'
import Col from 'react-bootstrap/Col'

import { useMutation } from "@tanstack/react-query"

import { ClassProbabilitiesType } from "@/redux/inferenceSettings"
import { showModal } from "@/redux/modal"
import { useAppDispatch, useAppSelector } from "@/redux/reduxHooks"

import useRefresh from "@/hooks/useRefresh"
import { useSetResults } from "@/hooks/useSetResults"

import getReplaceQuestion from "@/utils/getReplaceQuestion"
import { ROUTES } from "@/utils/routes"
import uploadModelAndSampleFiles from "@/utils/uploadModelAndSampleFiles"

import { InputType, RunInferenceDocument, RunInferenceMutation, RunInferenceMutationVariables, useModelSummaryQuery } from "@/graphql/generated"
import graphqlMultipartFormFetcher from "@/utils/graphqlMultipartFormFetcher"

import SelectInputDataType from "@/components/SelectInputDataType/SelectInputDataType"
import SelectOrUploadModel, { CUSTOM_MODEL_VALUE } from "@/components/SelectOrUploadModel/SelectOrUploadModel"
import UploadSampleFiles from "@/components/UploadSampleFiles/UploadSampleFiles"

import styles from "./SettingsForm.module.scss"


//what to upload for a model that reads these
const FILES_OF_INPUTS = {
  [InputType.Picture]: "pictures",
  [InputType.Sound]: "recordings",
  [InputType.Table]: "tables",
  [InputType.Video]: "videos",
}

type PipelineRequest = {
  modelFile: File | null, //the model to upload, null for one that the server has
  modelName: string,
  replace: boolean, //whether the model takes the place of another one with its name
  sampleFiles: File[],
}

export default function SettingsForm() {
  const router = useRouter()

  const dispatch = useAppDispatch()
  const setResults = useSetResults()
  const refresh = useRefresh()
  const modelName = useAppSelector(state => state.inferenceSettings.modelName)

  const [uploadModelFile, setUploadModelFile] = useState<File | null>(null)
  const [modelSelection, setModelSelection] = useState<string>(modelName)//preset the dropdown to the value from redux
  const [sampleFiles, setSampleFiles] = useState<File[]>([])

  const isOnServer = modelSelection !== "" && modelSelection !== CUSTOM_MODEL_VALUE
  const inputType = useModelSummaryQuery({modelName: modelSelection}, {enabled: isOnServer, retry: false}).data?.modelSummary?.inputType

  const {mutate:runPipeline, isLoading: runPipelineIsLoading} = useMutation({
    mutationFn: async ({modelFile, modelName, replace, sampleFiles}: PipelineRequest) => {
      await uploadModelAndSampleFiles(modelFile, sampleFiles, replace) //first upload the model and sample files
      refresh(modelFile?.name)

      /* Run pipeline */
      const data = await graphqlMultipartFormFetcher<RunInferenceMutation, RunInferenceMutationVariables>(
        RunInferenceDocument, 
        { 
          modelName,
          sampleFilenames: sampleFiles.map(d => d.name),
        }
      )()


      /* Save data and go to dashboard */
      await setResults({
        modelName,
        runId: data.runInference.runId,
        samples: data.runInference.samples.map(s => ({
          classProbabilities: s.labels.reduce((acc, l) => {
            acc[l.label] = l.confidence
            return acc
          }, {} as ClassProbabilitiesType),
          coordinates: s.coordinates,
          inputData: s.inputData,
          ood: s.ood,
        })),
      })
      router.push(ROUTES.DASHBOARD) //redirect to dashboard
    },
    onError: (error, request) => {
      dispatch(showModal(getReplaceQuestion(error, request.modelName, () => runPipeline({...request, replace: true})) ?? {
        body: (error as Error).message,
        canClose: true,
        header: "Error Running Pipeline",
      }))
    }
  })

  const start = () => {
    const modelFile = modelSelection===CUSTOM_MODEL_VALUE ? uploadModelFile : null
    runPipeline({modelFile, modelName: modelFile?.name || modelSelection, replace: false, sampleFiles})
  }

  const { disabled, text } = (():{
    text: string,
    disabled: boolean,
  } => {
    if(runPipelineIsLoading) { //if the user has not uploaded files yet
      return {
        disabled: true,
        text: "Analyzing...",
      }
    }
    else if(
      modelSelection === "custom"
      && uploadModelFile === null
    ) { //if the user has not uploaded files yet
      return {
        disabled: true,
        text: "To analyze files, upload your EQUI(NE)\u{00B2} model",
      }
    }
    else if(
      sampleFiles.length === 0
    ) { //if the user has not uploaded files yet
      return {
        disabled: true,
        text: "To analyze files, upload your input data file(s)",
      }
    }
    else {
      return {
        disabled: false,
        text: "4) Analyze Files",
      }
    }
  })()

  return (
    <div id={styles.settingsForm}>
      <h1>Analysis Settings</h1>

      <br/>

      <Row>
        <Col>
          <SelectOrUploadModel
            modelName={modelSelection}
            setModelName={setModelSelection}
            setUploadModelFile={setUploadModelFile}
            uploadModelFile={uploadModelFile}
            title="1) Select a Model to Use for Analysis"
          />

          <hr/>

          {inputType ? <p className="mb-0">2) This model reads {FILES_OF_INPUTS[inputType]}. Select {inputType === InputType.Table ? ".csv or .pt files with the same columns as the training data" : "the files themselves, or .zip files of them"}.</p> : <SelectInputDataType/>}

          <hr/>
          
          <UploadSampleFiles
            sampleFiles={sampleFiles}
            setSampleFiles={setSampleFiles}
            title="3) Select Data File(s)"
          />
        </Col>
      </Row>


      <hr/>

      <Button variant="primary" onClick={() => !disabled && start()} disabled={disabled}>{text}</Button>
      <br/>
    </div>
  )
}
