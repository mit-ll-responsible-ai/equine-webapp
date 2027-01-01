// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT

import React, { useEffect } from "react"
import Link from "next/link"

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faUpload, faSitemap } from '@fortawesome/free-solid-svg-icons'
import Button from 'react-bootstrap/Button'
import Form from 'react-bootstrap/Form'

import { ROUTES } from "@/utils/routes"

import { useModelsQuery } from "@/graphql/generated"

import { closeModal, showModal } from "@/redux/modal"
import { useAppDispatch } from "@/redux/reduxHooks"

import styles from "./SelectOrUploadModel.module.scss"
import { useRouter } from "next/router"


export const CUSTOM_MODEL_VALUE="custom"

// this component abstracts querying available models on the server to let the user pick one
// or to let the user upload a new model file
export default function SelectOrUploadModel({
  modelName,
  setModelName,
  setUploadModelFile,
  uploadModelFile,
  title
}:{
  modelName: string, //the name of the model, can be "custom"
  setModelName: React.Dispatch<React.SetStateAction<string>>, //set the name of the model to use
  setUploadModelFile: React.Dispatch<React.SetStateAction<File | null>>, //set the file to upload
  uploadModelFile: File | null, //the file to be uploaded
  title:string,
}) {
  const dispatch = useAppDispatch()
  const router = useRouter()

  const { data:availableModels, error, isLoading } = useModelsQuery({}, {staleTime: Infinity})
  useEffect(() => {
    //check the URL to see if we need to pull out a model name
    if(typeof router.query.modelName === "string") {// if there is a model name in the URL
      setModelName(router.query.modelName) // preset the model name in the UI dropdown
    }
  },[router.query.modelName, setModelName])
  useEffect(() => {
    if(!isLoading) {
      //keep the selected model if it is an option, else select the first option
      const options = [...(availableModels?.models.map(m => m.name) || []), CUSTOM_MODEL_VALUE]
      setModelName(selected => options.includes(selected) ? selected : options[0])
    }
  },[availableModels, isLoading, router.query.modelName, setModelName])
  
  useEffect(() => {
    if(error) {
      dispatch(showModal({
        body: (error as Error).message,
        canClose: true,
        header: "Error Requesting the available models",
      }))
    }
    else {
      dispatch(closeModal())
    }
  }, [dispatch, error])

  

  const onChangeUploadModelFile = async (e:React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if(files && files[0]) { // if there are files selected
      setUploadModelFile(files[0]) // save the full model file into this component's state
      // note that modelName should still be "custom"
    }

    e.target.value = ""
  }

  const showUploadModelButton = () => {
    if(modelName === CUSTOM_MODEL_VALUE) {
      return (
        <div>
          <div id={styles.uploadModelContainer}>
            <span>
              {/* btn-check hides the input and shows its focus on the label after it */}
              <input id="loadEquineModelFile" className="btn-check" type="file" accept=".eq" onChange={onChangeUploadModelFile}/>
              <label htmlFor="loadEquineModelFile" className="btn btn-primary">Upload My Own EQUI(NE)² Model <FontAwesomeIcon icon={faUpload}/></label> &nbsp;
            </span>
            {uploadModelFile && (
              <p>{uploadModelFile.name}</p>
            )}
          </div>
          <br/>
          <div>
            <Link href={ROUTES.TRAINING}>
              <Button variant="secondary">Train a New Model <FontAwesomeIcon icon={faSitemap}/></Button>
            </Link>
          </div>
        </div>
      )
    }
  }
  


  if(isLoading) {
    return <p style={{textAlign:"center"}}>Loading Available Models...</p>
  }
  return (
    <div className={styles.selectOrUploadModel}>
      <Form.Group controlId="model">
        <Form.Label>{title}</Form.Label>
        <Form.Select value={modelName} onChange={
          (e) => setModelName(e.target.value)
        }>
          {availableModels?.models.map(modelData => 
            <option key={modelData.name} value={modelData.name}>{modelData.name}</option>
          )}
          <option value={CUSTOM_MODEL_VALUE}>Upload My Own EQUI(NE)² Model</option>
        </Form.Select>
      </Form.Group>
      
      {showUploadModelButton()}
    </div>
  )
}
