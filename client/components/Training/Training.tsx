// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import React, { useEffect, useMemo, useState } from "react"

import Button from 'react-bootstrap/Button'
import Col from 'react-bootstrap/Col'
import Container from 'react-bootstrap/Container'
import Form from 'react-bootstrap/Form'
import FormLabel from 'react-bootstrap/FormLabel'
import Row from 'react-bootstrap/Row'
import Spinner from 'react-bootstrap/Spinner'

import { useMutation } from "@tanstack/react-query"

import InputError from "@/components/Input/InputError"
import ValidatedInput from "@/components/Input/ValidatedInput"

import useRefresh from "@/hooks/useRefresh"
import getOutlierScoreText from "@/utils/getOutlierScoreText"
import setDocumentTitle from "@/utils/setDocumentTitle"
import uploadModelAndSampleFiles from "@/utils/uploadModelAndSampleFiles"


import {
  StartTrainingDocument,
  StartTrainingMutation,
  StartTrainingMutationVariables
} from "@/graphql/generated"
import { GraphqlError } from "@/utils/graphqlFetcher"
import graphqlMultipartFormFetcher from "@/utils/graphqlMultipartFormFetcher"

import ElapsedTime from "./ElapsedTime"
import TrainingSuccess from "./TrainingSuccess"
import UploadSampleFiles from "@/components/UploadSampleFiles/UploadSampleFiles"

import styles from "./Training.module.scss"
import { ButtonGroup } from "react-bootstrap"


const MAX_INT = 2147483647 //the largest number that the server reads

//ids of the fields that explain what the server refuses, by the argument of the training request
const FIELDS_OF_ARGUMENTS: {[argument: string]: string} = {
  hiddenSizes: "hiddenSizes",
  newModelName: "newModelName",
  sampleFilenames: "loadSampleFiles",
}

const Training = () => {
  /* State for GraphQL */
  const [activation, setActivation] = useState<string>("relu")
  const [episodes, setEpisodes] = useState<string>("") //empty uses the server's default for the model type
  const [embOutDimAutoDetect, setEmbOutDimAutoDetect] = useState<boolean>(true)
  const [embOutDim, setEmbOutDim] = useState<string>("")
  const [hiddenSizesText, setHiddenSizesText] = useState<string>("64, 64")
  const [newModelName, setNewModelName] = useState<string>("My New Model")
  const [trainModelType, setTrainModelType] = useState<"EquineGP" | "EquineProtonet">("EquineProtonet")
  const [sampleFiles, setSampleFiles] = useState<File[]>([])
  const [supportSize, setSupportSize] = useState<string>("") //empty uses the server's default for the model type


  /* State for UI */
  const newModelNameError = useMemo(() => {
    if(newModelName.trim()==="") return "Model Name must be meaningful"
    if(["*","/","\\"].some(c => newModelName.indexOf(c)>=0)) return "Model Name cannot contain * or slashes"
    return ""
  }, [newModelName])
  const episodesName = trainModelType==="EquineGP" ? "Epochs" : "Episodes"
  const episodesError = episodes==="" ? "" : getWholeNumberError(episodesName, episodes, 1)
  const supportSizeError = supportSize==="" ? "" : getWholeNumberError("Support Size", supportSize, trainModelType==="EquineGP" ? 1 : 2)
  const embOutDimError = embOutDimAutoDetect ? "" : getWholeNumberError("Embedding Output Dimension", embOutDim, trainModelType==="EquineGP" ? 3 : 1)
  const hiddenSizes = hiddenSizesText.trim()==="" ? [] : hiddenSizesText.split(",").map(size => Number(size))
  const hiddenSizesError = hiddenSizes.length <= 64 && hiddenSizes.every(size => Number.isInteger(size) && size > 0 && size <= MAX_INT) ? "" : `Hidden Layer Sizes must be at most 64 whole numbers from 1 to ${MAX_INT}, separated by commas`

  const refresh = useRefresh()

  /* Misc */
  useEffect(() => setDocumentTitle("Training"), []) //set the document title

  const {canStartTraining, buttonText} = (() => {
    if(newModelNameError || episodesError || supportSizeError || embOutDimError || hiddenSizesError) {
      return {
        canStartTraining: false,
        buttonText: "Correct the Errors Above",
      }
    }
    else if(sampleFiles.length === 0) {
      return {
        canStartTraining: false,
        buttonText: "Upload Labeled Data Files",
      }
    }
    return {
      canStartTraining: true,
      buttonText: "Start Training!",
    }
  })()

  /* Training Mutation */
  const {data:trainedModel, error, isLoading:isTraining, mutate:startTraining, reset} = useMutation<{milliseconds: number, warnings: string[]}, Error>({
    mutationFn: async () => {
      const start = Date.now()
      await uploadModelAndSampleFiles(null, sampleFiles) //first upload the sample files
  
      const variables:StartTrainingMutationVariables = {
        activation,
        episodes: episodes==="" ? undefined : Number(episodes),
        hiddenSizes,
        newModelName,
        embOutDim: embOutDimAutoDetect ? 0 : Number(embOutDim),
        sampleFilenames: sampleFiles.map(s => s.name),
        supportSize: supportSize==="" ? undefined : Number(supportSize),
        trainModelType,
      }
  
      const data = await graphqlMultipartFormFetcher<StartTrainingMutation, StartTrainingMutationVariables>(
        StartTrainingDocument, variables
      )()
      if(!data.startTraining.success) {
        throw new Error("Training was not successful")
      }
      refresh(newModelName + ".eq")
      return {milliseconds: Date.now() - start, warnings: data.startTraining.warnings}
    },
  })

  //the field that the server refused, undefined if the error is about none
  const refusedField = error instanceof GraphqlError && error.argument ? FIELDS_OF_ARGUMENTS[error.argument] : undefined
  const getRefusal = (id: string) => error && id===refusedField ? error.message : ""
  useEffect(() => { //show the state of the training or the error, which are next to this element
    const element = document.getElementById(refusedField || "startTraining")
    if(isTraining || error) element?.scrollIntoView({block: "center"})
    if(error) element?.focus()
  }, [error, isTraining, refusedField])

  //wrap the setter of a field that the server can refuse, to remove the refusal when the field changes
  const withReset = <Value,>(setValue: (value: Value) => void) => (value: Value) => {
    reset()
    setValue(value)
  }

  const initState = () => { //this is passed to the training success component
    setNewModelName("My New Model")
    reset()
    setSampleFiles([])
  }


  const renderContent = () => {
    if(trainedModel) {
      return (
        <TrainingSuccess
          milliseconds={trainedModel.milliseconds}
          modelName={newModelName}
          trainAnother={initState}
          warnings={trainedModel.warnings}
        />
      )
    }

    return (
      <React.Fragment>
        <h3 id="trainingTitle">Train an EQUI(NE)² Model</h3>
        <br/>
        <Container as="fieldset" aria-labelledby="trainingTitle" disabled={isTraining}>
          <Row>
            <Col sm={12} lg={6}>
              <Form.Group controlId="newModelName">
                <Form.Label>New Model Name</Form.Label>
                <ValidatedInput error={newModelNameError || getRefusal("newModelName")} onChange={withReset(setNewModelName)} placeholder="Model Name" value={newModelName}/>
              </Form.Group>

              <br/>

              <Form.Group controlId="trainModelType">
                <Form.Label>Model Type</Form.Label>
                <Form.Select aria-describedby="trainModelTypeHelp" value={trainModelType} onChange={e => setTrainModelType(e.target.value as "EquineProtonet" | "EquineGP")}>
                  <option value="EquineProtonet">Equine Protonet</option>
                  <option value="EquineGP">Equine Gaussian Processes</option>
                </Form.Select>
                <Form.Text id="trainModelTypeHelp">{getOutlierScoreText(trainModelType)}</Form.Text>
              </Form.Group>
              <br/>
            </Col>
            <Col sm={12} lg={6}>
              <Form.Group controlId="episodes">
                <Form.Label>{episodesName}</Form.Label>
                <ValidatedInput error={episodesError} inputMode="numeric" onChange={setEpisodes} placeholder="Default for the model type" value={episodes}/>
              </Form.Group>
              <br/>
              <Form.Group controlId="supportSize">
                <Form.Label>Support Size (Examples per Class)</Form.Label>
                <ValidatedInput error={supportSizeError} helpId="supportSizeHelp" inputMode="numeric" onChange={setSupportSize} placeholder="Default for the model type" value={supportSize}/>
                <Form.Text id="supportSizeHelp">The model keeps this many training examples of each class. The plots show them, and their average is the prototype of the class.</Form.Text>
              </Form.Group>
              <br/>
              <Form.Group controlId="embOutDim">
                <Form.Label>Embedding Output Dimension</Form.Label>
                <br/>
                <div style={{display: "flex", justifyContent: "space-between", alignItems: "center"}}>
                  <ButtonGroup aria-label="Embedding Output Dimension">
                    <Button variant={embOutDimAutoDetect ? "secondary" : "outline-secondary"} onClick={() => {
                      setEmbOutDimAutoDetect(true)
                    }}>Automatic</Button>
                    <Button variant={embOutDimAutoDetect ? "outline-secondary" : "secondary"} onClick={() => {
                      setEmbOutDimAutoDetect(false)
                    }}>Custom</Button>
                  </ButtonGroup>
                  {!embOutDimAutoDetect && (
                    <div style={{width: "calc(100% - 205px)"}}>
                      <ValidatedInput error={embOutDimError} helpId="embOutDimHelp" inputMode="numeric" onChange={setEmbOutDim} value={embOutDim}/>
                    </div>
                  )}
                </div>
                <Form.Text id="embOutDimHelp">This is the number of deep features from the feature embedding. You can let the server choose it from the number of classes or set a custom value. Documentation is <a href={trainModelType==="EquineGP"?"https://mit-ll-responsible-ai.github.io/equine/reference/equine/equine_gp/":"https://mit-ll-responsible-ai.github.io/equine/reference/equine/equine_protonet/"} target="_blank">here</a>.</Form.Text>
              </Form.Group>
            </Col>
          </Row>

          <hr/>

          <Row>
            <Col sm={12} lg={6}>
              <Form.Group controlId="hiddenSizes">
                <Form.Label>Hidden Layer Sizes of the Embedding Network</Form.Label>
                <ValidatedInput error={hiddenSizesError || getRefusal("hiddenSizes")} onChange={withReset(setHiddenSizesText)} placeholder="64, 64" value={hiddenSizesText}/>
              </Form.Group>
            </Col>
            <Col sm={12} lg={6}>
              <Form.Group controlId="activation">
                <Form.Label>Activation of the Hidden Layers</Form.Label>
                <Form.Select value={activation} onChange={e => setActivation(e.target.value)}>
                  <option value="relu">ReLU</option>
                  <option value="gelu">GELU</option>
                  <option value="tanh">Tanh</option>
                  <option value="sigmoid">Sigmoid</option>
                </Form.Select>
              </Form.Group>
            </Col>
          </Row>

          <br/>

          <FormLabel>Upload Labeled Data Files</FormLabel>
          <p>A .csv file needs headings, and one column with the heading &quot;label&quot; or &quot;labels&quot; that holds the class of each row as a whole number. All other columns must hold numbers. Give them similar scales before you upload the file: the server does not rescale them, and a column with much larger numbers than the others can make the model much less accurate.</p>
          <UploadSampleFiles
            error={getRefusal("loadSampleFiles")}
            sampleFiles={sampleFiles}
            setSampleFiles={withReset(setSampleFiles)}
            title="Upload Labeled Data"
          />

          <hr/>
        </Container>


        <div id={styles.submitButtonContainer}>
          <h4 role="status">{isTraining && <><Spinner aria-hidden size="sm"/> Training {newModelName}</>}</h4>
          {isTraining && <p><ElapsedTime/> so far. Keep this page open until the training ends. The server does not say how much is left.</p>}
          <InputError error={!refusedField && error?.message}/>
          <Button id="startTraining" variant="primary" disabled={!canStartTraining || isTraining} onClick={() => startTraining()}>
            {isTraining ? "Training..." : buttonText}
          </Button>
        </div>
      </React.Fragment>
    )
  }

  return (
    <div id={styles.training}>
      {renderContent()}
    </div>
  )
}

export default Training

/**
 * @param name  name of the field
 * @param text  text of the field
 * @param min   smallest number that the field takes
 * @returns     what to change if the text is not a whole number from min to MAX_INT, else an empty string
 */
function getWholeNumberError(name: string, text: string, min: number) {
  const isValid = text.trim()!=="" && Number.isInteger(Number(text)) && Number(text) >= min && Number(text) <= MAX_INT
  return isValid ? "" : `${name} must be a whole number from ${min} to ${MAX_INT}`
}
