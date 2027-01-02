// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import React, { useEffect } from "react"
import Link from "next/link"
import { useRouter } from "next/router"
import { useMutation } from "@tanstack/react-query"

import { showModal } from "@/redux/modal"
import { useAppDispatch, useAppSelector } from "@/redux/reduxHooks"

import Button from 'react-bootstrap/Button'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faDownload, faUpload } from '@fortawesome/free-solid-svg-icons'
import { timeFormat } from 'd3'

import useRefresh from "@/hooks/useRefresh"

import { downloadUrlAsFile } from "@/utils/downloadFile"
import getReplaceQuestion from "@/utils/getReplaceQuestion"
import graphqlMultipartFormFetcher from "@/utils/graphqlMultipartFormFetcher"
import { ROUTES } from "@/utils/routes"
import setDocumentTitle from "@/utils/setDocumentTitle"

import { UploadModelDocument, UploadModelMutation, UploadModelMutationVariables, useModelsQuery } from "@/graphql/generated"


const getSummaryUrl = (modelName: string) => `${ROUTES.MODELS}?${new URLSearchParams({modelName})}`

const formatTime = timeFormat("%B %d, %Y %H:%M:%S")

/** The models on the server, with a link to the summary of each */
function ModelsPage() {
  const dispatch = useAppDispatch()
  const refresh = useRefresh()
  const router = useRouter()
  const serverUrl = useAppSelector(state => state.uiSettings.serverUrl)

  const { data:modelsData, error:modelsError, isLoading } = useModelsQuery({})

  useEffect(() => setDocumentTitle("Models"), [])
  useEffect(() => {
    if(modelsError) {
      dispatch(showModal({
        body: (modelsError as Error).message,
        canClose: true,
        header: "Error requesting the available models",
      }))
    }
  }, [dispatch, modelsError])

  const { isLoading: isUploading, mutate: uploadModel } = useMutation({
    mutationFn: async ({modelFile, replace}: UploadModelMutationVariables) => {
      const data = await graphqlMultipartFormFetcher<UploadModelMutation, UploadModelMutationVariables>(UploadModelDocument, {modelFile, replace})()
      if(!data.uploadModel?.success) {
        throw new Error("The server did not say that it stored the model. Reload this page, and upload the file again if the model is not in the list.")
      }
      refresh(modelFile.name)
      router.push(getSummaryUrl(modelFile.name))
    },
    onError: (error: Error, {modelFile}) => {
      dispatch(showModal(getReplaceQuestion(error, modelFile.name, () => uploadModel({modelFile, replace: true})) ?? {
        body: error.message,
        canClose: true,
        header: "There was an error uploading the model",
      }))
    },
  })

  const downloadModel = (modelName: string) => {
    downloadUrlAsFile(
      `${serverUrl}${ROUTES.API_DOWNLOAD_MODEL}/${encodeURIComponent(modelName)}`,
      `${modelName}`,
    ).catch(err => {
      dispatch(showModal({
        body: err.message,
        canClose: true,
        header: "Error downloading model",
      }))
    })
  }

  return (
    <div className="p-3">
      <h1>Models</h1>
      <p>These are the models on the server. The summary of a model says when it was trained, and shows its training examples.</p>

      {isLoading && <p>Loading...</p>}
      {modelsData?.models.length===0 && <p>The server has no models. Upload one, or train a new one.</p>}
      {modelsData && modelsData.models.length > 0 && (
        <table className="table align-middle">
          <thead>
            <tr>
              <th>Model Name</th>
              <th>Last Modified</th>
              <th>File</th>
            </tr>
          </thead>

          <tbody>
            {modelsData.models.map(m =>
              <tr key={m.name}>
                <td className="text-break"><Link href={getSummaryUrl(m.name)}>{m.name}</Link></td>
                <td>{formatTime(new Date(m.lastModified*1000))}</td>
                <td>
                  <Button aria-label={`Download ${m.name}`} variant="secondary" onClick={() => downloadModel(m.name)} size="sm">
                    <FontAwesomeIcon icon={faDownload}/>
                  </Button>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      )}

      <div className="d-flex flex-wrap gap-2">
        {/* btn-check hides the input and shows its focus on the label after it */}
        <input id="loadEquineModelFile" className="btn-check" type="file" accept=".eq" disabled={isUploading} onChange={e => {
          if(e.target.files?.[0]) uploadModel({modelFile: e.target.files[0], replace: false})
          e.target.value = "" //clear the choice of the user
        }}/>
        <label htmlFor="loadEquineModelFile" className="btn btn-primary">{isUploading ? "Uploading..." : <>Upload My Own EQUI(NE)² Model <FontAwesomeIcon icon={faUpload}/></>}</label>
        <Link className="btn btn-secondary" href={ROUTES.TRAINING}>Train a New Model</Link>
      </div>
    </div>
  )
}

export default ModelsPage
