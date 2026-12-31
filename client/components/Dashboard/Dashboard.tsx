// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import React, { useEffect, useMemo, useState } from "react"
import Button from 'react-bootstrap/Button'
import OverlayTrigger from 'react-bootstrap/OverlayTrigger'
import Tooltip from 'react-bootstrap/Tooltip'
import { faDownload, faNewspaper } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";

import { useAppDispatch, useAppSelector } from "@/redux/reduxHooks"
import type { SampleType } from "@/redux/inferenceSettings"
import { showModal } from "@/redux/modal"

import { GetPrototypeSupportEmbeddingsQuery, useGetPrototypeSupportEmbeddingsQuery, useModelSummaryQuery } from "@/graphql/generated"

import ControlBar from "@/components/ControlBar/ControlBar"
import EmptyDashboard, { DashboardDataType } from "./EmptyDashboard"
import Filters from "@/components/Filters/Filters"
import SamplePage from "@/components/SamplePage/SamplePage"
import SamplesBarChart from "@/components/SamplesBarChart/SamplesBarChart"
import SamplesTable from "@/components/SamplesTable/SamplesTable"

import useAddress from "@/hooks/useAddress"
import useFilters, { getFilterLabels, sampleMatchesFilters } from "@/hooks/useFilters"
import useSampleTable, { SampleRow } from "@/hooks/useSampleTable"

import determineSampleCondition from "@/utils/determineSampleCondition"
import { downloadStringAsFile } from "@/utils/downloadFile"
import getSampleNumber from "@/utils/getSampleNumber"
import getLocalStorageItem from "@/utils/localStorage/getLocalStorageItem"
import { ROUTES } from "@/utils/routes"
import setDocumentTitle from "@/utils/setDocumentTitle"
import setLocalStorageItem from "@/utils/localStorage/setLocalStorageItem"

import packageJson from "@/package.json"

import getClassCounts from "./getClassCounts"

import styles from "./Dashboard.module.scss"
import Link from "next/link"
import ScatterUQ from "../ScatterUQ/ScatterUQ"
import ScatterUQDataWrapper from "../ScatterUQ/ScatterUQDataWrapper"
import { getRelevantPrototypeSupportEmbeddingsForSample } from "@/utils/getRelevantPrototypeSupportEmbeddingsForSample"


export default function Dashboard() {
  const address = useAddress()
  const linkedSample = address.get("sample")
  useEffect(() => setDocumentTitle(linkedSample ? `Sample ${linkedSample}` : "Dashboard"))

  //make sure that the model name is selected (ie not empty)
  //before calling the useGetPrototypeSupportEmbeddingsQuery hook in DashboardContent
  const modelName = useAppSelector(state => state.inferenceSettings.modelName)

  return (
    <div id={styles.dashboard}>
      {modelName ? <DashboardContent linkedRun={address.get("run")} linkedSample={linkedSample}/> : <EmptyDashboard/>}
    </div>
  )
}


//the address can name a sample and its run
function DashboardContent({linkedRun, linkedSample}: {linkedRun: string | null, linkedSample: string | null}) {
  //initialize state from local storage
  const [classConfidenceThreshold, setClassConfidenceThreshold] = useState<number>(getLocalStorageItem("confidenceThreshold", 70))
  const [inDistributionThreshold, setInDistributionThreshold] = useState<number>(getLocalStorageItem("inDistributionThreshold", 95))

  const dispatch = useAppDispatch()
  const {
    inputDataType,
    modelName,
    runId,
    samples,
  } = useAppSelector(state => state.inferenceSettings)
  const serverUrl = useAppSelector(state => state.uiSettings.serverUrl)

  //memoize processing the samples and application class counts
  const sampleConditions = useMemo(() => samples.map(
    sample => determineSampleCondition(sample, classConfidenceThreshold, inDistributionThreshold)
  ),[classConfidenceThreshold,inDistributionThreshold,samples])
  const classCounts = useMemo(() => getClassCounts(samples, sampleConditions), [sampleConditions, samples])
  const labels = useMemo(() => getFilterLabels(samples), [samples])
  
  const { chosen, filters, setChosen, setFilters, toggleFilter } = useFilters(labels)

  const {
    data: prototypeSupportEmbeddings, 
    error: uqVizError, 
    isLoading: uqVizIsLoading,
  } = useGetPrototypeSupportEmbeddingsQuery({modelName}, {staleTime: Infinity, retry: false})
  const { data: summary, isLoading: summaryIsLoading } = useModelSummaryQuery({modelName}, {staleTime: Infinity, retry: false})
  const modelType = summary?.modelSummary?.modelType

  //filter the samples depending on the selections the user made in the filters
  const rows = useMemo(() => samples.map((sample, i) => ({sample, sampleCondition: sampleConditions[i]})), [sampleConditions, samples])
  const filteredRows = useMemo(() => rows.filter(
    ({sample, sampleCondition}) => sampleMatchesFilters(filters, sample, sampleCondition, chosen)
  ), [chosen, filters, rows])
  const table = useSampleTable(filteredRows)

  //the global plot is shown from a click on its button until other samples or verdicts are shown
  const [globalPlotRows, setGlobalPlotRows] = useState<SampleRow[]>()
  const isGlobalPlotShown = globalPlotRows?.length === filteredRows.length && filteredRows.every(
    ({sample, sampleCondition}, i) => sample === globalPlotRows[i].sample && sampleCondition === globalPlotRows[i].sampleCondition
  )
  if(globalPlotRows && !isGlobalPlotShown) setGlobalPlotRows(undefined)

  const getUrl = (sample?: SampleType) => (
    ROUTES.DASHBOARD + (sample ? `#${new URLSearchParams({run: `${runId}`, sample: `${getSampleNumber(sample)}`})}` : "")
  )

  const downloadData = (samples: SampleType[], runId: number, fileName: string) => {
    if(modelName === "") {
      dispatch(showModal({
        body: `This could indicate a bug in the app state. This data file should still mostly work. But if you were to upload this data file later, the app will not know what model was used.`,
        canClose: true,
        header: "Warning: No Model Name was Found in State",
      }))
    }

    const data:DashboardDataType = {
      modelName,
      runId,
      samples,
      version: packageJson.version,
    }
    downloadStringAsFile(
      JSON.stringify(data),
      fileName,
    )
  }

  if(uqVizIsLoading || summaryIsLoading) {
    return <div className="box"><p>Loading...</p></div>
  }
  else if(uqVizError) {
    return (
      <div className="box">
        <p>Error getting the prototype and support example embeddings for model {modelName}:</p>
        <pre>{(uqVizError as Error).message}</pre>
      </div>
    )
  }
  else if(samples.length>0 && prototypeSupportEmbeddings?.getPrototypeSupportEmbeddings.length) {
    const filteredSamples = filteredRows.map(d => d.sample)
    const filteredSampleConditions = filteredRows.map(d => d.sampleCondition)

    if(linkedSample !== null) {
      return (
        <SamplePage
          classConfidenceThreshold={classConfidenceThreshold}
          getUrl={getUrl}
          inDistributionThreshold={inDistributionThreshold}
          linkProblem={linkedRun === `${runId}` ? undefined : `Sample ${linkedSample} of this link belongs to another run than the results in this tab. To see it, reload this page and upload the JSON file that you downloaded for that run, or analyze its files again and choose the sample in the table. Both remove the present results from this tab, so download them first if you need them.`}
          modelType={modelType}
          number={linkedSample}
          renderPlot={({sample, sampleCondition}) => (
            <ScatterUQDataWrapper
              inDistributionThreshold={inDistributionThreshold}
              inputDataType={inputDataType}
              modelName={modelName}
              sampleConditions={[sampleCondition]}
              prototypeSupportEmbeddings={getRelevantPrototypeSupportEmbeddingsForSample(sample, sampleCondition, prototypeSupportEmbeddings)}
              runId={runId}
              samples={[sample]}
              serverUrl={serverUrl}
            >
              {props => <ScatterUQ height={800} modelType={modelType} {...props}/>}
            </ScatterUQDataWrapper>
          )}
          rows={rows}
          table={table}
        />
      )
    }

    return (
      <div id={styles.isData}>
        <div className="box">
          <h2>Results for model: {modelName}</h2>

          <div>
            <Link href={`${ROUTES.MODEL_SUMMARY_PAGE}?${new URLSearchParams({modelName,inputDataType})}`}>
              <Button variant="secondary">Go to Model Summary Page <FontAwesomeIcon icon={faNewspaper}/></Button>
            </Link>

            <OverlayTrigger
              overlay={
                <Tooltip id="downloadAllDataTooltip">
                  Download all data as JSON file
                </Tooltip>
              }
              placement="bottom"
            >
              <Button aria-label="Download all data as JSON file" id={styles.downloadButton} variant="secondary" onClick={() => downloadData(samples, runId, "equine_data.json")}>
                <FontAwesomeIcon icon={faDownload}/>
              </Button>
            </OverlayTrigger>
          </div>            
        </div>

        <div className="box">
          <ControlBar
            chosen={chosen}
            classConfidenceThreshold={classConfidenceThreshold}
            filters={filters}
            getUrl={getUrl}
            inDistributionThreshold={inDistributionThreshold}
            modelType={modelType}
            samples={samples}
            setChosen={setChosen}
            changeClassConfidenceThreshold={(newThreshold: number) => {
              setLocalStorageItem("confidenceThreshold", newThreshold)
              setClassConfidenceThreshold(newThreshold)
            }}
            changeInDistributionThreshold={(newThreshold: number) => {
              setLocalStorageItem("inDistributionThreshold", newThreshold)
              setInDistributionThreshold(newThreshold)
            }}
          />
        </div>

        <div className="box">
          <SamplesBarChart classCounts={classCounts} modelType={modelType}/>
        </div>

        <Filters
          classCounts={classCounts}
          filters={filters}
          labels={labels}
          modelType={modelType}
          setFilters={setFilters}
          toggleFilter={toggleFilter}
        />

        <SamplesTable
          {...table}
          classConfidenceThreshold={classConfidenceThreshold}
          downloadSamples={() => downloadData(
            filteredSamples,
            runId,
            "equine_filtered_data.json",
          )}
          getUrl={getUrl}
          inDistributionThreshold={inDistributionThreshold}
          modelType={modelType}
          numSamples={samples.length}
        />

        <div className="box">
          <h4>Global Scatterplot with UMAP</h4>

          <p>This plot shows all the samples that pass the filters and your choice on the map, and the training examples of their classes. The server computes it only when you click the button, which can take long for many samples. Click it again when other samples or verdicts are shown.</p>
          <Button aria-disabled={isGlobalPlotShown} className={`mb-3 ${isGlobalPlotShown ? "disabled" : ""}`} disabled={filteredSamples.length === 0} onClick={() => setGlobalPlotRows(filteredRows)}>
            Draw Global Scatterplot ({filteredSamples.length} sample(s))
          </Button>

          {isGlobalPlotShown && (() => {
            //Each local plot has its one or two relevant prototypeSupportEmbeddings.
            //We need to merge all of them together for the global plot.
            //This is basically a set merging operation.
            const mergedPrototypeSupportEmbeddings = Object.values(
              filteredRows.reduce((acc,d) => {
                getRelevantPrototypeSupportEmbeddingsForSample(d.sample, d.sampleCondition, prototypeSupportEmbeddings).getPrototypeSupportEmbeddings.forEach(pse => {
                  acc[pse.label] = pse //add this relevant PSE to the set
                })
                return acc
              }, {} as {[label:string]: GetPrototypeSupportEmbeddingsQuery["getPrototypeSupportEmbeddings"][number]})
            )

            return (
              <ScatterUQDataWrapper
                inDistributionThreshold={inDistributionThreshold}
                inputDataType={inputDataType}
                method="umap"
                modelName={modelName}
                sampleConditions={filteredSampleConditions}
                prototypeSupportEmbeddings={{
                  getPrototypeSupportEmbeddings: mergedPrototypeSupportEmbeddings
                }}
                runId={runId}
                samples={filteredSamples}
                serverUrl={serverUrl}
              >
                {props => (
                  <ScatterUQ
                    {...props}
                    height={800}
                    modelType={modelType}
                    thresholds={5}
                  />
                )}
              </ScatterUQDataWrapper>
            )
          })()}
        </div>
        
      </div>
    )
  }

  return <EmptyDashboard/>
}