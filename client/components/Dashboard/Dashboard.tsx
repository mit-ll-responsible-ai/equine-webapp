// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import React, { useMemo, useState } from "react"
import Button from 'react-bootstrap/Button'
import OverlayTrigger from 'react-bootstrap/OverlayTrigger'
import Tooltip from 'react-bootstrap/Tooltip'
import { faDownload, faNewspaper } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";

import { useAppDispatch, useAppSelector } from "@/redux/reduxHooks"
import type { SampleType } from "@/redux/inferenceSettings"
import { showModal } from "@/redux/modal"

import { useGetPrototypeSupportEmbeddingsQuery, useModelSummaryQuery } from "@/graphql/generated"

import ControlBar from "@/components/ControlBar/ControlBar"
import DocumentTitle from "@/components/DocumentTitle"
import EmptyDashboard, { DashboardDataType } from "./EmptyDashboard"
import Filters from "@/components/Filters/Filters"
import SamplePage from "@/components/SamplePage/SamplePage"
import SamplesBarChart from "@/components/SamplesBarChart/SamplesBarChart"
import SamplesTable from "@/components/SamplesTable/SamplesTable"

import useAddress from "@/hooks/useAddress"
import useFilters, { getFilterLabels, sampleMatchesFilters } from "@/hooks/useFilters"
import useKeptResults from "@/hooks/useKeptResults"
import useSampleTable, { SampleRow } from "@/hooks/useSampleTable"

import determineSampleCondition from "@/utils/determineSampleCondition"
import { downloadStringAsFile } from "@/utils/downloadFile"
import getSampleNumber from "@/utils/getSampleNumber"
import getThresholds from "@/utils/localStorage/getThresholds"
import { ROUTES } from "@/utils/routes"
import setLocalStorageItem from "@/utils/localStorage/setLocalStorageItem"

import packageJson from "@/package.json"

import getClassCounts from "./getClassCounts"
import GlobalPlot from "./GlobalPlot"
import KeptResults from "./KeptResults"

import styles from "./Dashboard.module.scss"
import Link from "next/link"
import ScatterUQ from "../ScatterUQ/ScatterUQ"
import ScatterUQDataWrapper from "../ScatterUQ/ScatterUQDataWrapper"
import { getRelevantPrototypeSupportEmbeddingsForSample } from "@/utils/getRelevantPrototypeSupportEmbeddingsForSample"


export default function Dashboard() {
  const address = useAddress()

  //make sure that the model name is selected (ie not empty)
  //before calling the useGetPrototypeSupportEmbeddingsQuery hook in DashboardContent
  const hasResults = useAppSelector(({inferenceSettings: {modelName, samples}}) => modelName !== "" && samples.length > 0)
  const isLoading = useKeptResults(hasResults)

  return (
    <div id={styles.dashboard}>
      <KeptResults hasResults={hasResults}/>
      {hasResults ? <DashboardContent linkedRun={address.get("run")} linkedSample={address.get("sample")}/> : isLoading ? <Loading/> : <EmptyDashboard/>}
    </div>
  )
}


const Loading = () => <div className="box"><DocumentTitle title="Dashboard"/><p>Loading...</p></div>


//the address can name a sample and its run
function DashboardContent({linkedRun, linkedSample}: {linkedRun: string | null, linkedSample: string | null}) {
  //initialize state from local storage
  const [classConfidenceThreshold, setClassConfidenceThreshold] = useState<number>(() => getThresholds().classConfidenceThreshold)
  const [inDistributionThreshold, setInDistributionThreshold] = useState<number>(() => getThresholds().inDistributionThreshold)

  const dispatch = useAppDispatch()
  const {
    dateTrained,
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
      inputDataType,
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
    return <Loading/>
  }

  const downloadButton = (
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
  )

  const isModelReplaced = dateTrained !== undefined && !!summary?.modelSummary && dateTrained !== summary.modelSummary.dateTrained
  if(prototypeSupportEmbeddings?.getPrototypeSupportEmbeddings.length && !isModelReplaced) {
    const filteredSamples = filteredRows.map(d => d.sample)

    if(linkedSample !== null) {
      return (
        <SamplePage
          classConfidenceThreshold={classConfidenceThreshold}
          getUrl={getUrl}
          inDistributionThreshold={inDistributionThreshold}
          linkProblem={linkedRun === `${runId}` ? undefined : linkedRun === null ? `This link names sample ${linkedSample}, but not its run, so it can mean a sample of another run. Choose the sample in the table of all samples.` : `Sample ${linkedSample} of this link belongs to another run than the results in this browser, which keeps only the latest ones. To see it, remove these results and upload the JSON file that you downloaded for that run, or analyze its files again and choose the sample in the table. Download these results first if you need them.`}
          modelType={modelType}
          number={linkedSample}
          renderPlot={({sample, sampleCondition}) => (
            <ScatterUQDataWrapper
              inDistributionThreshold={inDistributionThreshold}
              inputDataType={inputDataType}
              method={modelType === "EquineGP" ? "gp_radial" : "pca"}
              modelName={modelName}
              sampleConditions={[sampleCondition]}
              prototypeSupportEmbeddings={getRelevantPrototypeSupportEmbeddingsForSample(sample, sampleCondition, prototypeSupportEmbeddings, modelType)}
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
      <>
        <DocumentTitle title="Dashboard"/>
        <div className="box">
          <h1>Results for model: {modelName}</h1>

          <div>
            <Link className="btn btn-secondary" href={`${ROUTES.MODELS}?${new URLSearchParams({modelName,inputDataType})}`}>See Model Summary <FontAwesomeIcon icon={faNewspaper}/></Link>

            {downloadButton}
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
          renderInput={inputDataType === "Tabular" ? undefined : ({inputData}) => (
            <div className="align-items-center d-flex fw-normal gap-2 small text-break">
              {inputDataType !== "Sound" && <img alt="" height={48} loading="lazy" src={`${serverUrl}${ROUTES.API_INFERENCE_IMAGE}/${runId}/${inputData.dataIndex}`}/>}
              {inputData.file}
            </div>
          )}
        />

        <div className="box">
          <h2>Global Scatterplot with UMAP</h2>

          <p>This plot shows all the samples that pass the filters and your choice on the map, and the training examples of their classes. The server computes it only when you click the button, which can take long for many samples. Click it again when other samples or verdicts are shown.</p>
          <Button aria-disabled={isGlobalPlotShown} className={`mb-3 ${isGlobalPlotShown ? "disabled" : ""}`} disabled={filteredSamples.length === 0} onClick={() => setGlobalPlotRows(filteredRows)}>
            Draw Global Scatterplot ({filteredSamples.length} sample(s))
          </Button>

          {isGlobalPlotShown && (
            <GlobalPlot
              inDistributionThreshold={inDistributionThreshold}
              inputDataType={inputDataType}
              modelName={modelName}
              modelType={modelType}
              prototypeSupportEmbeddings={prototypeSupportEmbeddings}
              rows={globalPlotRows}
              runId={runId}
              serverUrl={serverUrl}
            />
          )}
        </div>
      </>
    )
  }

  return (
    <div className="box">
      <DocumentTitle title="Dashboard"/>
      {downloadButton}
      <h1>Results for model: {modelName}</h1>
      {uqVizError ? (
        <>
          <p>Error getting the training examples of the model {modelName}:</p>
          <pre className="text-wrap">{(uqVizError as Error).message}</pre>
        </>
      ) : isModelReplaced ? (
        <p>The model {modelName} on the server is not the one that computed these results: it was trained again, or another model was stored under its name. Its training examples do not belong to the results, so this page does not show them. Analyze the files again to get the results of the new model.</p>
      ) : (
        <p>The model {modelName} has no training examples to compare the samples with, so this page does not show the results. Train the model on the training page, which keeps examples in it, and analyze the files again.</p>
      )}
    </div>
  )
}