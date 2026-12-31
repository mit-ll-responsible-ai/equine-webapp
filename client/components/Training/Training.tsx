// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import React, { useEffect, useMemo } from "react"
import Link from "next/link"

import Button from 'react-bootstrap/Button'
import Col from 'react-bootstrap/Col'
import Container from 'react-bootstrap/Container'
import Form from 'react-bootstrap/Form'
import FormLabel from 'react-bootstrap/FormLabel'
import Row from 'react-bootstrap/Row'
import Spinner from 'react-bootstrap/Spinner'

import InputError from "@/components/Input/InputError"
import ValidatedInput from "@/components/Input/ValidatedInput"

import getClassAverageName from "@/utils/getClassAverageName"
import getOutlierScoreText from "@/utils/getOutlierScoreText"
import setDocumentTitle from "@/utils/setDocumentTitle"
import { GraphqlError } from "@/utils/graphqlFetcher"
import { ROUTES } from "@/utils/routes"
import { InputType, useEncodersQuery } from "@/graphql/generated"

import ElapsedTime from "./ElapsedTime"
import LabeledDataFormat, { INPUTS } from "./LabeledDataFormat"
import MediaClasses, { useMediaDescription } from "./MediaClasses"
import SelectEncoder, { OWN_ENCODER } from "./SelectEncoder"
import { useTraining } from "./TrainingProvider"
import TrainingSuccess from "./TrainingSuccess"
import UploadSampleFiles from "@/components/UploadSampleFiles/UploadSampleFiles"

import styles from "./Training.module.scss"
import { ButtonGroup } from "react-bootstrap"


const MAX_INT = 2147483647 //the largest number that the server reads

//ids of the fields that explain what the server refuses, by the argument of the training request
const FIELDS_OF_ARGUMENTS: {[argument: string]: string} = {
  encoder: "encoder",
  hiddenSizes: "hiddenSizes",
  newModelName: "newModelName",
  sampleFilenames: "loadSampleFiles",
}

const Training = () => {
  const {changeForm, error, form, isTraining, isUploading, request, showPage, startTraining, trainAnother, trainedModel} = useTraining()
  const {activation, embOutDim, embOutDimAutoDetect, episodes, hiddenSizesText, inputType, newModelName, sampleFiles, supportSize, trainModelType} = form
  useEffect(showPage, [showPage])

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

  /* Pictures, videos and sound */
  const isTable = inputType===InputType.Table
  const {data: encodersData, error: encodersError} = useEncodersQuery()
  const encoders = encodersData?.encoders.filter(({inputTypes}) => inputTypes.includes(inputType)) ?? []
  const encoder = form.encoder || encoders.find(({name}) => name.includes("/"))?.name || OWN_ENCODER
  const {description, error: mediaError, isReading} = useMediaDescription(inputType, sampleFiles)

  /* Misc */
  useEffect(() => setDocumentTitle("Training"), []) //set the document title

  const {canStartTraining, buttonText} = (() => {
    if(newModelNameError || episodesError || supportSizeError || (isTable && (embOutDimError || hiddenSizesError)) || (!isTable && mediaError)) {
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
    else if(!isTable && (encoder===OWN_ENCODER || !description || description.classes.length < 2)) {
      return {
        canStartTraining: false,
        buttonText: encoder===OWN_ENCODER ? "Upload Your Encoder" : isReading ? "Reading the Files..." : "Upload Examples of at Least 2 Classes",
      }
    }
    return {
      canStartTraining: true,
      buttonText: "Start Training!",
    }
  })()

  const start = () => startTraining({
    files: sampleFiles,
    start: Date.now(),
    variables: {
      activation,
      encoder: isTable ? undefined : encoder,
      episodes: episodes==="" ? undefined : Number(episodes),
      hiddenSizes,
      inputType,
      newModelName,
      embOutDim: isTable && !embOutDimAutoDetect ? Number(embOutDim) : 0,
      sampleFilenames: sampleFiles.map(s => s.name),
      supportSize: supportSize==="" ? undefined : Number(supportSize),
      trainModelType,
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

  const renderContent = () => {
    if(trainedModel) {
      return (
        <TrainingSuccess
          milliseconds={trainedModel.milliseconds}
          modelName={trainedModel.modelName}
          trainAnother={trainAnother}
          warnings={trainedModel.warnings}
        />
      )
    }

    return (
      <React.Fragment>
        <h1 id="trainingTitle">Train an EQUI(NE)² Model</h1>
        <br/>
        <Container as="fieldset" aria-labelledby="trainingTitle" disabled={isTraining}>
          <Form.Group controlId="inputType">
            <Form.Label>What Should the Model Learn From?</Form.Label>
            <Form.Select value={inputType} onChange={e => {
              const inputType = e.target.value as InputType
              changeForm({encoder: "", inputType, sampleFiles: [], trainModelType: inputType===InputType.Table ? "EquineProtonet" : "EquineGP"})
            }}>
              {[InputType.Table, InputType.Picture, InputType.Video, InputType.Sound].map(type => <option key={type} value={type}>{INPUTS[type].option}</option>)}
            </Form.Select>
          </Form.Group>
          <br/>
          {!isTable && <>
            <SelectEncoder
              encoder={encoder}
              encoders={encoders}
              error={getRefusal("encoder") || (encodersError as Error | null)?.message}
              inputType={inputType}
              setEncoder={encoder => changeForm({encoder})}
            />
            <br/>
          </>}
          <Row>
            <Col sm={12} lg={6}>
              <Form.Group controlId="newModelName">
                <Form.Label>New Model Name</Form.Label>
                <ValidatedInput error={newModelNameError || getRefusal("newModelName")} onChange={newModelName => changeForm({newModelName})} placeholder="Model Name" value={newModelName}/>
              </Form.Group>

              <br/>

              <Form.Group controlId="trainModelType">
                <Form.Label>Model Type</Form.Label>
                <Form.Select aria-describedby="trainModelTypeHelp" value={trainModelType} onChange={e => changeForm({trainModelType: e.target.value as "EquineProtonet" | "EquineGP"})}>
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
                <ValidatedInput error={episodesError} inputMode="numeric" onChange={episodes => changeForm({episodes})} placeholder="Default for the model type" value={episodes}/>
              </Form.Group>
              <br/>
              <Form.Group controlId="supportSize">
                <Form.Label>Support Size (Examples per Class)</Form.Label>
                <ValidatedInput error={supportSizeError} helpId="supportSizeHelp" inputMode="numeric" onChange={supportSize => changeForm({supportSize})} placeholder="Default for the model type" value={supportSize}/>
                <Form.Text id="supportSizeHelp">The model keeps this many training examples of each class. The plots show them, and their average as the {getClassAverageName(trainModelType)}.</Form.Text>
              </Form.Group>
              <br/>
              {isTable && <Form.Group controlId="embOutDim">
                <Form.Label>Embedding Output Dimension</Form.Label>
                <br/>
                <div style={{display: "flex", justifyContent: "space-between", alignItems: "center"}}>
                  <ButtonGroup aria-label="Embedding Output Dimension">
                    <Button variant={embOutDimAutoDetect ? "secondary" : "outline-secondary"} onClick={() => changeForm({embOutDimAutoDetect: true})}>Automatic</Button>
                    <Button variant={embOutDimAutoDetect ? "outline-secondary" : "secondary"} onClick={() => changeForm({embOutDimAutoDetect: false})}>Custom</Button>
                  </ButtonGroup>
                  {!embOutDimAutoDetect && (
                    <div style={{width: "calc(100% - 205px)"}}>
                      <ValidatedInput error={embOutDimError} helpId="embOutDimHelp" inputMode="numeric" onChange={embOutDim => changeForm({embOutDim})} value={embOutDim}/>
                    </div>
                  )}
                </div>
                <Form.Text id="embOutDimHelp">This is the number of deep features from the feature embedding. You can let the server choose it from the number of classes or set a custom value. Documentation is <a href={trainModelType==="EquineGP"?"https://mit-ll-responsible-ai.github.io/equine/reference/equine/equine_gp/":"https://mit-ll-responsible-ai.github.io/equine/reference/equine/equine_protonet/"} target="_blank">here</a>.</Form.Text>
              </Form.Group>}
            </Col>
          </Row>

          <hr/>

          {isTable && <>
          <Row>
            <Col sm={12} lg={6}>
              <Form.Group controlId="hiddenSizes">
                <Form.Label>Hidden Layer Sizes of the Embedding Network</Form.Label>
                <ValidatedInput error={hiddenSizesError || getRefusal("hiddenSizes")} onChange={hiddenSizesText => changeForm({hiddenSizesText})} placeholder="64, 64" value={hiddenSizesText}/>
              </Form.Group>
            </Col>
            <Col sm={12} lg={6}>
              <Form.Group controlId="activation">
                <Form.Label>Activation of the Hidden Layers</Form.Label>
                <Form.Select value={activation} onChange={e => changeForm({activation: e.target.value})}>
                  <option value="relu">ReLU</option>
                  <option value="gelu">GELU</option>
                  <option value="tanh">Tanh</option>
                  <option value="sigmoid">Sigmoid</option>
                </Form.Select>
              </Form.Group>
            </Col>
          </Row>
          </>}

          <br/>

          <FormLabel>Upload Labeled Data Files</FormLabel>
          <p>
            <LabeledDataFormat inputType={inputType}/>
            {isTable && " Give them similar scales before you upload the file: the server does not rescale them, and a column with much larger numbers than the others can make the model much less accurate."}
          </p>
          <UploadSampleFiles
            error={getRefusal("loadSampleFiles") || (isTable ? "" : mediaError?.message)}
            sampleFiles={sampleFiles}
            setSampleFiles={sampleFiles => changeForm({sampleFiles})}
            title="Upload Labeled Data"
          />
          {!isTable && <div className="mt-2" role="status">
            {isReading && <p><Spinner aria-hidden size="sm"/> Uploading and reading the files...</p>}
            {description && <MediaClasses description={description} inputType={inputType}/>}
          </div>}

          <hr/>
        </Container>


        <div id={styles.submitButtonContainer}>
          <div className="h4" role="status">{isTraining && <><Spinner aria-hidden size="sm"/> {isUploading ? "Uploading the files for" : "Training"} {newModelName}</>}</div>
          {isTraining && request && <p>
            <ElapsedTime start={request.start}/> so far. {isUploading ? "Keep this tab open until the files are uploaded." : <>
              The server does not say how much is left. You can use the other pages meanwhile: a notice says how the training ended. If you close or reload this tab, the server still finishes the training, but the app cannot tell you how it ended. Look for the model on the <Link href={ROUTES.MODELS}>Models page</Link> then.
            </>}
          </p>}
          <InputError error={!refusedField && error?.message}/>
          <Button id="startTraining" variant="primary" disabled={!canStartTraining || isTraining} onClick={start}>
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
