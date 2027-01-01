// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import React, { useEffect } from 'react'
import Link from 'next/link';
import { ColumnChart } from 'react-chartkick';
import { timeFormat } from 'd3'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faChartBar, faHome } from '@fortawesome/free-solid-svg-icons'


import { useAppDispatch, useAppSelector } from '@/redux/reduxHooks';

import useDarkMode from "@/hooks/useDarkMode"

import InfoTooltip from "@/components/InfoTooltip/InfoTooltip"
import SelectInputDataType from "@/components/SelectInputDataType/SelectInputDataType"
import TestModel from "@/components/TestModel/TestModel"
import ScatterUQ from '@/components/ScatterUQ/ScatterUQ';
import ScatterUQDataWrapper from '@/components/ScatterUQ/ScatterUQDataWrapper';

import { darkModeLibraryOptions } from "@/utils/chartkick"
import { ROUTES } from "@/utils/routes"
import setDocumentTitle from "@/utils/setDocumentTitle"

import { InputType, useModelSummaryQuery, useGetPrototypeSupportEmbeddingsQuery } from '@/graphql/generated'

import { useRouter } from 'next/router';
import { INPUT_DATA_TYPES, setSelectedInputDataType } from '@/redux/inferenceSettings';
import { DATA_TYPE_OF_INPUTS } from '@/utils/dataTypeOfInputs';
import { isIn } from '@/utils/isIn';


const formatTime = timeFormat("%B %d, %Y %H:%M:%S")


const ModelSummaryPage = () => {
  const dispatch = useAppDispatch()
  const {
    runId,
    samples,
    selectedInputDataType,
  } = useAppSelector(state => state.inferenceSettings)
  const darkMode = useDarkMode()
  const serverUrl = useAppSelector(state => state.uiSettings.serverUrl)

  const router = useRouter()
  const modelName = typeof router.query.modelName === "string" ? router.query.modelName : ""
  const queryInputDataType = typeof router.query.inputDataType === "string" ? router.query.inputDataType : ""
  useEffect(() => {
    if(isIn(INPUT_DATA_TYPES, queryInputDataType)) dispatch(setSelectedInputDataType(queryInputDataType))
  }, [dispatch, queryInputDataType])

  useEffect(() => setDocumentTitle(`Model Summary - ${modelName}`), [modelName])



  const { data, error, isLoading } = useModelSummaryQuery({ modelName })

  const {
    data: prototypeSupportEmbeddings,
    error: prototypeSupportEmbeddingsError,
    isLoading: prototypeSupportEmbeddingsIsLoading
  } = useGetPrototypeSupportEmbeddingsQuery({modelName})



  const getContent = () => {
    if(isLoading) {
      return <div className="box">Loading...</div>
    }
    else if(error) {
      return <div className="box">Error: {(error as Error).message}</div>
    }
    else if(data?.modelSummary) {
      const {
        dateTrained,
        inputType,
        lastModified,
        modelType,
        numTrainExamples
      } = data.modelSummary
      const inputDataType = inputType ? DATA_TYPE_OF_INPUTS[inputType] : selectedInputDataType

      return (
        <div>
          <div className="box">
            <div><b>Date Trained:</b> {formatTime(new Date(dateTrained))}</div>
            <div><b>Model Type:</b> {modelType}</div>
          </div>

          <div className="box">
            <h2>
              Number of Training Examples per Label:&nbsp;
              <InfoTooltip placement="top" tooltipContent={`This graph shows how many examples per label the model was trained on.${modelType === "EquineProtonet" ? " It does not count the examples that the training set aside to calibrate the model." : ""}`}/>
            </h2>
            <div aria-label={`Bar chart: ${numTrainExamples.map(e => `${e.label}: ${e.numExamples}`).join(", ")}`} role="img">
              <ColumnChart
                data={numTrainExamples.reduce((acc:{[label:string]: number}, {label, numExamples}) => {
                  acc[label] = numExamples
                  return acc
                }, {})}
                dataset={{ backgroundColor: "#949494", borderWidth: 0 }}
                ytitle={'# of Training Examples'}
                xtitle={'Class'}
                library={darkMode ? darkModeLibraryOptions : {}}
              />
            </div>
          </div>

          <TestModel key={`${modelName} ${lastModified}`} inputDataType={inputDataType} inputType={inputType ?? InputType.Table} modelName={modelName} modelType={modelType}/>

          <div className="box">
            <h2>Uncertainty Quantification Visualization</h2>
            {!inputType && <div className="mb-3" style={{maxWidth: "20rem"}}>
              <SelectInputDataType title="Show the Training Examples as"/>
            </div>}
            {(() => {
              if(prototypeSupportEmbeddingsIsLoading) {
                return <p>Loading...</p>
              }
              else if(prototypeSupportEmbeddingsError) {
                return (
                  <>
                    <p>Error getting the training examples of the model {modelName}:</p>
                    <pre>{(prototypeSupportEmbeddingsError as Error).message}</pre>
                  </>
                )
              }
              else if(prototypeSupportEmbeddings) {
                return (
                  <ScatterUQDataWrapper
                    inputDataType={inputDataType}
                    runId={runId}
                    method="umap"
                    modelName={modelName}
                    prototypeSupportEmbeddings={prototypeSupportEmbeddings}
                    serverUrl={serverUrl}
                  >
                    {props => <ScatterUQ modelType={modelType} {...props}/>}
                  </ScatterUQDataWrapper>
                )
              }
            })()}
          </div>
        </div>
      )
    }
  }

  return (
    <>
      <div className="box">
        <h1 className="text-break">Summary for {modelName}</h1>

        <div className="d-flex flex-wrap gap-2">
          <Link className="btn btn-secondary" href={ROUTES.MODELS}>All Models</Link>
          {data && (
            samples.length > 0 //if there are samples
            ? ( //offer to go back to the dashboard
              <Link className="btn btn-secondary" href={ROUTES.DASHBOARD}>Go to Dashboard Page <FontAwesomeIcon icon={faChartBar}/></Link>
            )
            : ( //else offer to use this model to run the pipeline
              <Link className="btn btn-secondary" href={`${ROUTES.LANDING}?${new URLSearchParams({modelName})}`}>Analyze files with this Model <FontAwesomeIcon icon={faHome}/></Link>
            )
          )}
        </div>
      </div>
      
      {getContent()}
    </>
  )
}

export default ModelSummaryPage
