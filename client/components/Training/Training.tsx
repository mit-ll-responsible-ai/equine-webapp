// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import React, { useEffect, useMemo, useRef, useState } from "react"

import Button from 'react-bootstrap/Button'
import Col from 'react-bootstrap/Col'
import Container from 'react-bootstrap/Container'
import Form from 'react-bootstrap/Form'
import FormLabel from 'react-bootstrap/FormLabel'
import Row from 'react-bootstrap/Row'

import { useMutation } from "@tanstack/react-query"

import { closeModal, showModal } from "@/redux/modal"
import { useAppDispatch } from "@/redux/reduxHooks"

import InputError from "@/components/Input/InputError"

import useRefresh from "@/hooks/useRefresh"
import setDocumentTitle from "@/utils/setDocumentTitle"
import uploadModelAndSampleFiles from "@/utils/uploadModelAndSampleFiles"


import {
  StartTrainingDocument,
  StartTrainingMutation,
  StartTrainingMutationVariables
} from "@/graphql/generated"
import graphqlMultipartFormFetcher from "@/utils/graphqlMultipartFormFetcher"

import TrainingSuccess from "./TrainingSuccess"
import UploadSampleFiles from "@/components/UploadSampleFiles/UploadSampleFiles"

import styles from "./Training.module.scss"
import InfoTooltip from "../InfoTooltip/InfoTooltip"
import { ButtonGroup } from "react-bootstrap"


const Training = () => {
  /* State for GraphQL */
  const [activation, setActivation] = useState<string>("relu")
  const [episodes, setEpisodes] = useState<number | undefined>() //undefined uses the server's default for the model type
  const [embOutDimAutoDetect, setEmbOutDimAutoDetect] = useState<boolean>(true)
  const [embOutDim, setNumInputFeatures] = useState<number>(0)
  const [hiddenSizesText, setHiddenSizesText] = useState<string>("64, 64")
  const [newModelName, setNewModelName] = useState<string>("My New Model")
  const [trainModelType, setTrainModelType] = useState<"EquineGP" | "EquineProtonet">("EquineGP")
  const [sampleFiles, setSampleFiles] = useState<File[]>([])


  /* State for UI */
  const newModelNameError = useMemo(() => {
    if(newModelName.trim()==="") return "Model Name must be meaningful"
    if(["*","/","\\"].some(c => newModelName.indexOf(c)>=0)) return "Model Name name cannot contain * or slashes"
    return ""
  }, [newModelName])
  const episodeNumberError = episodes!==undefined && episodes < 1 ? "Episodes must be at least 1" : ""
  const hiddenSizes = hiddenSizesText.trim()==="" ? [] : hiddenSizesText.split(",").map(size => Number(size))
  const hiddenSizesError = hiddenSizes.every(size => Number.isInteger(size) && size > 0) ? "" : "Hidden Layer Sizes must be whole numbers above 0, separated by commas"

  /* Redux setup */
  const dispatch = useAppDispatch()

  const refresh = useRefresh()

  /* Misc */
  const initTrainTime = useRef<number>(new Date().getTime()) //used to estimate how much time is remaining
  useEffect(() => setDocumentTitle("Training"), []) //set the document title
  
  //TODO model training progress

  const {canStartTraining, buttonText} = (() => {
    if(newModelNameError) {
      return {
        canStartTraining: false,
        buttonText: "Model Name Error",
      }
    }
    else if(hiddenSizesError) {
      return {
        canStartTraining: false,
        buttonText: "Hidden Layer Sizes Error",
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
  const {data:trainingResponse, mutate:startTraining, reset} = useMutation({
    mutationFn: async () => {
      if(!canStartTraining) { //if we cannot start training
        return false
      }
      await uploadModelAndSampleFiles(null, sampleFiles) //first upload the sample files
  
      const variables:StartTrainingMutationVariables = {
        activation,
        episodes,
        hiddenSizes,
        newModelName,
        embOutDim: embOutDimAutoDetect ? 0 : embOutDim,
        sampleFilenames: sampleFiles.map(s => s.name),
        trainModelType,
      }
  
      initTrainTime.current = new Date().getTime() //mark the time in case the server doesn't send a 0% progress update
      
      dispatch(showModal({
        canClose: false,
        header: "Training...",
      }))
      const data = await graphqlMultipartFormFetcher<StartTrainingMutation, StartTrainingMutationVariables>(
        StartTrainingDocument, variables
      )()
      dispatch(closeModal()) //close the modal
      if(!data.startTraining.success) {
        throw new Error("Training was not successful")
      }
      refresh(newModelName + ".eq")
      return data.startTraining.success
    },
    onError: (error) => {
      dispatch(showModal({
        body: (error as Error).message,
        canClose: true,
        header: "Error During Training",
      }))
    }
  })

  const initState = () => { //this is passed to the training success component
    setNewModelName("My New Model")
    reset()
    setSampleFiles([])
  }


  const renderContent = () => {
    if(trainingResponse) {
      return (
        <TrainingSuccess
          modelName={newModelName}
          trainAnother={initState}
        />
      )
    }

    return (
      <React.Fragment>
        <h3>Train an EQUI(NE)² Model</h3>
        <br/>
        <Container>
          <Row>
            <Col sm={12} lg={6}>
              <Form.Group controlId="newModelName">
                <Form.Label>New Model Name</Form.Label>
                <Form.Control
                  isInvalid={newModelNameError.length > 0}
                  onChange={e => setNewModelName(e.target.value)}
                  placeholder="Model Name"
                  type="text"
                  value={newModelName}
                />
                <InputError error={newModelNameError}/>
              </Form.Group>

              <br/>

              <Form.Group controlId="trainModelType">
                <Form.Label>Model Type</Form.Label>
                <Form.Control as="select" value={trainModelType} onChange={(e:React.ChangeEvent<HTMLInputElement>) => setTrainModelType(e.target.value as "EquineProtonet" | "EquineGP")}>
                  <option value="EquineProtonet">Equine Protonet</option>
                  <option value="EquineGP">Equine Gaussian Processes</option>
                </Form.Control>
              </Form.Group>
              <br/>
            </Col>
            <Col sm={12} lg={6}>
              <Form.Group controlId="episodes">
                <Form.Label>Episodes</Form.Label>
                <Form.Control
                  isInvalid={episodeNumberError.length > 0}
                  onChange={e => setEpisodes(e.target.value==="" ? undefined : parseInt(e.target.value))}
                  placeholder="Default for the model type"
                  step={1}
                  type="number"
                  value={episodes ?? ""}
                />
                <InputError error={episodeNumberError}/>
              </Form.Group>
              <br/>
              <Form.Group controlId="embOutDim">
                <Form.Label>
                  Embedding Output Dimension &nbsp;
                  <InfoTooltip
                    placement="top"
                    tooltipContent={<p style={{paddingBottom: 0}}>This is the number of deep features from the feature embedding. You can let the server choose it from the number of classes or set a custom value. Documentation is <a href={trainModelType==="EquineGP"?"https://mit-ll-responsible-ai.github.io/equine/reference/equine/equine_gp/":"https://mit-ll-responsible-ai.github.io/equine/reference/equine/equine_protonet/"} target="_blank">here</a></p>}
                  />
                </Form.Label>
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
                    <Form.Control
                      isInvalid={isNaN(embOutDim)}
                      onChange={e => setNumInputFeatures(parseInt(e.target.value))}
                      placeholder="Episodes"
                      step={1}
                      min={0}
                      type="number"
                      value={embOutDim}
                      style={{
                        display: "inline-block",
                        width: "calc(100% - 205px)",
                      }}
                    />
                  )}
                </div>
                <InputError error={isNaN(embOutDim) ? "Number of Input Features must be a number" : ""}/>
              </Form.Group>
            </Col>
          </Row>

          <hr/>

          <Row>
            <Col sm={12} lg={6}>
              <Form.Group controlId="hiddenSizes">
                <Form.Label>Hidden Layer Sizes of the Embedding Network</Form.Label>
                <Form.Control
                  isInvalid={hiddenSizesError.length > 0}
                  onChange={e => setHiddenSizesText(e.target.value)}
                  placeholder="64, 64"
                  type="text"
                  value={hiddenSizesText}
                />
                <InputError error={hiddenSizesError}/>
              </Form.Group>
            </Col>
            <Col sm={12} lg={6}>
              <Form.Group controlId="activation">
                <Form.Label>Activation of the Hidden Layers</Form.Label>
                <Form.Control as="select" value={activation} onChange={e => setActivation(e.target.value)}>
                  <option value="relu">ReLU</option>
                  <option value="gelu">GELU</option>
                  <option value="tanh">Tanh</option>
                  <option value="sigmoid">Sigmoid</option>
                </Form.Control>
              </Form.Group>
            </Col>
          </Row>

          <br/>

          <FormLabel>Upload Labeled Data Files</FormLabel>
          <p>Note that if you upload a .csv file, your headings MUST contain a column with the heading &quot;label&quot;</p>
          <UploadSampleFiles
            sampleFiles={sampleFiles}
            setSampleFiles={setSampleFiles}
            title="Upload Labeled Data"
          />

          <hr/>
        </Container>


        <div id={styles.submitButtonContainer}>
          <Button variant="primary" disabled={!canStartTraining} onClick={() => startTraining()}>
            {buttonText}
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


export function formatRemainingTime(milliseconds: number) {
  const seconds = Math.ceil(milliseconds / 1000)
  if(seconds < 60) {
    return `${seconds} second${seconds===1?"":"s"}`
  }

  return `${Math.floor(seconds/60)}m ${seconds%60}s`
}