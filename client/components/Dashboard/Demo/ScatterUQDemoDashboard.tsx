// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import React, { useEffect, useMemo, useState } from "react"
import dynamic from "next/dynamic"

import Alert from "react-bootstrap/Alert"
import Button from "react-bootstrap/Button"

import type { InputDataType, SampleType } from "@/redux/inferenceSettings"

import { GetPrototypeSupportEmbeddingsQuery } from "@/graphql/generated"

import useFilters, { getFilterLabels, sampleMatchesFilters } from "@/hooks/useFilters"
import useSampleTable from "@/hooks/useSampleTable"

import ControlBar from "@/components/ControlBar/ControlBar"
import Filters from "@/components/Filters/Filters"
import SamplesBarChart from "@/components/SamplesBarChart/SamplesBarChart"
import SamplesTable from "@/components/SamplesTable/SamplesTable"
import { FeatureDataQuery, ScatterUQDataProps, StructuredDimRedOutputType } from "@/components/ScatterUQ/types"

import determineSampleCondition, { SAMPLE_CONDITIONS } from "@/utils/determineSampleCondition"
import getLabelsSortedByProbability from "@/utils/getLabelsSortedByProbability"
import setDocumentTitle from "@/utils/setDocumentTitle"

import getClassCounts from "../getClassCounts"

import readDemoFile, { CLASS_CONFIDENCE_THRESHOLD, DemoFile, IN_DISTRO_THRESHOLD } from "./readDemoFile"

import mnistInferenceSamples from "./mnist-inference-samples.json"
import mnistPrototypeSupportExamples from "./mnist-prototype-support-examples.json"
import mnistTableDataUnpopulated from "./mnist-table-data.json"
import mnistGlobalUmapUnpopulated from "./mnist-global-umap.json"

import vnatInferenceSamples from "./vnat-inference-samples.json"
import vnatPrototypeSupportExamples from "./vnat-prototype-support-examples.json"
import vnatTableDataUnpopulated from "./vnat-table-data.json"
import vnatInferenceSamplesInput from "./vnat-inference-samples-input.json"
import vnatSupportExamplesInput from "./vnat-support-examples-input.json"
import vnatGlobalUmapUnpopulated from "./vnat-global-umap.json"

import styles from "./ScatterUQDemoDashboard.module.scss"
import HowToReadPlots from "@/components/ScatterUQ/HowToReadPlots"
import { SampleConditionText } from "@/components/ScatterUQ/SampleConditionText"
import { PaginationControls } from "@/components/PaginationControls/PaginationControls"
import { ColumnDef, flexRender, getCoreRowModel, getPaginationRowModel, useReactTable } from "@tanstack/react-table"

const ScatterUQ = dynamic(() => import("@/components/ScatterUQ/ScatterUQ"), {ssr: false}) //the browser draws the plots, the build does not


//these unpopulated data types have placeholders for the samples and prototypeSupportEmbeddings
//since these are often repeated and take up a lot of space if we store it as is in JSON stringified form
type UnpopulatedRowDataType = {
  continuity: number,
  inDistributionThreshold: number,
  stress: number,
  prototypeSupportEmbeddings: { getPrototypeSupportEmbeddings: string[] }, //we will replace the label strings with the actual prototypeSupportEmbedding
  samples: number[], //we will replace the dataIndex numbers with the actual inference sample
  srho: number,
  structuredEmbeddings: StructuredDimRedOutputType;
  trustworthiness: number;
}
type UnpopulatedGlobalUmapType = {
  continuity: number,
  inDistributionThreshold: number,
  stress: number,
  prototypeSupportEmbeddings: { getPrototypeSupportEmbeddings: string[] }, //we will replace the label strings with the actual prototypeSupportEmbedding
  samples: number[], //we will replace the dataIndex numbers with the actual inference sample
  srho: number,
  structuredEmbeddings: StructuredDimRedOutputType;
  trustworthiness: number;
}
const getSampleCondition = (sample: SampleType) => determineSampleCondition(sample, CLASS_CONFIDENCE_THRESHOLD, IN_DISTRO_THRESHOLD)

//we used these populating functions to replace the number placeholders with the actual samples, and the label placeholders with the actual prototypeSupportEmbeddings
function populateGlobalUmap(
  unpopulatedGlobalUmap: UnpopulatedGlobalUmapType,
  inferenceSamples: SampleType[],
  prototypeSupportExamples: GetPrototypeSupportEmbeddingsQuery["getPrototypeSupportEmbeddings"],
) {
  const samples = unpopulatedGlobalUmap.samples.map(n =>  inferenceSamples[n])
  return {
    ...unpopulatedGlobalUmap,
    sampleConditions: samples.map(getSampleCondition),
    samples,
    prototypeSupportEmbeddings: {
      getPrototypeSupportEmbeddings: unpopulatedGlobalUmap.prototypeSupportEmbeddings.getPrototypeSupportEmbeddings.map(label => {
        return prototypeSupportExamples.find(e => e.label === label)
      })
    } as GetPrototypeSupportEmbeddingsQuery
  }
}
function populateTableData(
  unpopulatedTableData: UnpopulatedRowDataType[],
  inferenceSamples: SampleType[],
  prototypeSupportExamples: GetPrototypeSupportEmbeddingsQuery["getPrototypeSupportEmbeddings"],
) {
  return unpopulatedTableData.map((e) => {
    const samples = e.samples.map(n =>  inferenceSamples[n])
    return {
      ...e,
      sampleConditions: samples.map(getSampleCondition),
      samples,
      prototypeSupportEmbeddings: {
        getPrototypeSupportEmbeddings: e.prototypeSupportEmbeddings.getPrototypeSupportEmbeddings.map(label => {
          return prototypeSupportExamples.find(e => e.label === label)
        })
      } as GetPrototypeSupportEmbeddingsQuery
    }
  })
}

const mnistGlobalUmap = populateGlobalUmap(mnistGlobalUmapUnpopulated, mnistInferenceSamples, mnistPrototypeSupportExamples)
const mnistTableData = populateTableData(mnistTableDataUnpopulated, mnistInferenceSamples, mnistPrototypeSupportExamples)

const vnatGlobalUmap = populateGlobalUmap(vnatGlobalUmapUnpopulated, vnatInferenceSamples, vnatPrototypeSupportExamples)
const vnatTableData = populateTableData(vnatTableDataUnpopulated, vnatInferenceSamples, vnatPrototypeSupportExamples)

const NO_FEATURE_DATA: FeatureDataQuery = { //for the images, this doesn't do anything
  queryKey: ["MnistDemo", {}],
  queryFn: async () => ({columnHeaders: [], featureData: []}),
}

export const DATA_OPTIONS = [
  {
    name: "Fashion-MNIST Example",
    description: "This model is trained on Fashion-MNIST, small gray images of clothes in 10 classes. The samples are more of these images, and handwritten digits from MNIST, which are unfamiliar (out of distribution): the model knows only clothes.",
    modelType: "EquineProtonet",
    inputDataType: "Image" as InputDataType,
    globalUmapData: mnistGlobalUmap,
    scatterUqData: mnistTableData,
    getInferenceSampleImageSrc: (dataIndex: number) => `./ScatterUQ-demo-images/FashionMNIST-ID_MNIST-OOD/images/sample-${dataIndex}.jpg`,
    getInferenceSampleTabularData: () => NO_FEATURE_DATA,
    getSupportExampleImageSrc:(dataIndex: number) => {
      const numSupportExamplesPerClass = mnistPrototypeSupportExamples[0].trainingExamples.length
      const supportIndex = dataIndex % numSupportExamplesPerClass
      const classIndex = Math.floor(dataIndex / numSupportExamplesPerClass)
      return `./ScatterUQ-demo-images/FashionMNIST-ID_MNIST-OOD/images/class-${classIndex}_support-${supportIndex}.jpg`
    },
    getSupportExampleTabularData: () => NO_FEATURE_DATA,
  },
  {
    name: "VNAT Example",
    description: "This model is trained on VNAT, the VPN/Non-VPN Network Application Traffic dataset. Each sample is a connection between computers, given as a table of 16 measurements instead of an image, for example its duration and the bytes in each direction. The model knows the classes streaming, chat and C2 (command and control).",
    modelType: "EquineProtonet",
    inputDataType: "Tabular" as InputDataType,
    globalUmapData: vnatGlobalUmap,
    scatterUqData: vnatTableData,
    getInferenceSampleImageSrc: () => "", //this doesn't do anything
    getInferenceSampleTabularData: (dataIndex: number): FeatureDataQuery => ({
      queryKey: ["VnatDemoSample", {dataIndex}],
      queryFn: async () => vnatInferenceSamplesInput[dataIndex],
    }),
    getSupportExampleImageSrc:() => "", //this doesn't do anything
    getSupportExampleTabularData: (dataIndex: number): FeatureDataQuery => ({
      queryKey: ["VnatDemoSupportExample", {dataIndex}],
      queryFn: async () => vnatSupportExamplesInput[dataIndex],
    }),
  }
]



export default function ScatterUQDemoDashboard({ files }: { files: DemoFile[] }) {
  useEffect(() => setDocumentTitle("Scatter UQ Demo Dashboard"))

  const options = useMemo(() => [...DATA_OPTIONS, ...files.map(readDemoFile)], [files])
  const [index, setIndex] = useState<number>(0)
  const {
    description,
    modelType,
    inputDataType,
    globalUmapData,
    scatterUqData,
    getInferenceSampleImageSrc,
    getInferenceSampleTabularData,
    getSupportExampleImageSrc,
    getSupportExampleTabularData,
  } = options[index]


  const classCounts = useMemo(() => getClassCounts(globalUmapData.samples, globalUmapData.sampleConditions), [globalUmapData])
  const labels = useMemo(() => getFilterLabels(globalUmapData.samples), [globalUmapData.samples])

  const { chosen, filters, setChosen, setFilters, toggleFilter } = useFilters(labels)

  const filteredTableData = scatterUqData.filter(({sampleConditions, samples}) => sampleMatchesFilters(filters, samples[0], sampleConditions[0], chosen))
  const rows = useMemo(() => globalUmapData.samples.map((sample, i) => ({sample, sampleCondition: globalUmapData.sampleConditions[i]})).filter(
    ({sample, sampleCondition}) => sampleMatchesFilters(filters, sample, sampleCondition, chosen)
  ), [chosen, filters, globalUmapData])
  const table = useSampleTable(rows)

  return (
    <div id="isData">
      <div className="box">
        <h2>ScatterUQ Demo</h2>
        <p>This page is a demo for the paper <a href="https://www.computer.org/csdl/proceedings-article/vis/2023/255700a246/1T3cOAGFXbi" target="_blank"><i>ScatterUQ: Interactive Uncertainty Visualizations for Multiclass Deep Learning Problems</i></a> by Harry X. Li, Steven Jorgensen, John Holodnak and Allan B. Wollaber (IEEE VIS 2023). The paper presents plots that compare a sample with training examples, to explain why a model is confident about its class, unsure between classes, or marks it as out of distribution.</p>

        {options.map(({name}, i) => 
          <span key={i}>
            <Button aria-pressed={index===i} variant={index===i?"primary":"outline-primary"} onClick={() => setIndex(i)}>{name}</Button>
            &nbsp;
          </span>
        )}
        <p className="mt-3 mb-0">{description}</p>
      </div>

      <div className="box">
        <Alert variant="warning">Normally the user can use the sliders below to adjust the outlier tolerance and class confidence threshold. When the sliders are changed, the verdict on each inference sample may change. However, since this is a static demo without a model and running server, these values are fixed in place.</Alert>
        <ControlBar
          chosen={chosen}
          classConfidenceThreshold={CLASS_CONFIDENCE_THRESHOLD}
          disabled
          filters={filters}
          inDistributionThreshold={IN_DISTRO_THRESHOLD}
          modelType={modelType}
          samples={globalUmapData.samples}
          setChosen={setChosen}
          changeClassConfidenceThreshold={() => {}}
          changeInDistributionThreshold={() => {}}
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

      <div className="box">
        <SamplesTable
          {...table}
          classConfidenceThreshold={CLASS_CONFIDENCE_THRESHOLD}
          inDistributionThreshold={IN_DISTRO_THRESHOLD}
          modelType={modelType}
          numSamples={globalUmapData.samples.length}
        />
      </div>

      <FilteredTable
        data={filteredTableData}
        getInferenceSampleImageSrc={getInferenceSampleImageSrc}
        getInferenceSampleTabularData={getInferenceSampleTabularData}
        getSupportExampleImageSrc={getSupportExampleImageSrc}
        getSupportExampleTabularData={getSupportExampleTabularData}
        inputDataType={inputDataType}
        modelType={modelType}
      />

      {/* <div className="box">
        <h4>Global Scatterplot with UMAP</h4>
        
        <ScatterUQ
          {...globalUmapData}
          inputDataType={inputDataType}
          getInferenceSampleImageSrc={getInferenceSampleImageSrc}
          getInferenceSampleTabularData={getInferenceSampleTabularData}
          getSupportExampleImageSrc={getSupportExampleImageSrc}
          getSupportExampleTabularData={getSupportExampleTabularData}
          startingHeight={600}
          thresholds={10}
        />
      </div> */}
      
    </div>
  )
}


const FilteredTable = ({
  data,
  getInferenceSampleImageSrc,
  getInferenceSampleTabularData,
  getSupportExampleImageSrc,
  getSupportExampleTabularData,
  inputDataType,
  modelType,
}: {
  data: {
    continuity: number,
    inDistributionThreshold: number,
    stress: number,
    prototypeSupportEmbeddings: GetPrototypeSupportEmbeddingsQuery,
    sampleConditions: SAMPLE_CONDITIONS[],
    samples: SampleType[],
    scree?: number[] | null,
    srho: number,
    structuredEmbeddings: StructuredDimRedOutputType,
    trustworthiness: number,
  }[],
  getInferenceSampleImageSrc: ScatterUQDataProps["getInferenceSampleImageSrc"],
  getInferenceSampleTabularData: ScatterUQDataProps["getInferenceSampleTabularData"],
  getSupportExampleImageSrc: ScatterUQDataProps["getSupportExampleImageSrc"],
  getSupportExampleTabularData: ScatterUQDataProps["getSupportExampleTabularData"],
  inputDataType: InputDataType,
  modelType: string,
}) => {
  // Define columns with custom renderers
  const columns:ColumnDef<typeof data[number]>[] = [
    {
      accessorKey: 'id',
      cell: (info) => {
        const d = info.row.original
        const labelsSortedByProbability = getLabelsSortedByProbability(d.samples[0], d.prototypeSupportEmbeddings)

        return (
          <div className="test">
            <br/>
            <br/>
            <SampleConditionText
              classConfidenceThreshold={CLASS_CONFIDENCE_THRESHOLD}
              condition={d.sampleConditions[0]}
              inDistributionThreshold={IN_DISTRO_THRESHOLD}
              modelType={modelType}
              sample={d.samples[0]}
              sortedLabels={labelsSortedByProbability}
            />
            <ScatterUQ
              {...d}
              inputDataType={inputDataType}
              modelType={modelType}
              getInferenceSampleImageSrc={getInferenceSampleImageSrc}
              getInferenceSampleTabularData={getInferenceSampleTabularData}
              getSupportExampleImageSrc={getSupportExampleImageSrc}
              getSupportExampleTabularData={getSupportExampleTabularData}
              height={800}
              thresholds={10}
            />
            <br/>
            <br/>
          </div>
        )
      },
    },
  ]

  // Initialize table
  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: {
      pagination: {
        pageSize: 10,
      },
    },
  });


  return (
    <div className="row">
      <div className="col">
        <div id={styles.filteredTable} className="box">
          <h3>Scatter UQ Inference Samples</h3>

          <p>Local Dimensionality Reduction Plots using PCA</p>
          <HowToReadPlots/>

          <div>
            <div style={{marginLeft:"-1rem",marginRight:"-1rem",marginBottom:"1rem"}}>
              {table.getRowModel().rows.map((row) => (
                <div key={row.id}>
                  {row.getVisibleCells().map((cell) => (
                    <div
                      key={cell.id}
                      style={{
                        border: '1px solid #ddd',
                        padding: '1rem',
                      }}
                    >
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </div>
                  ))}
                </div>
              ))}
            </div>

            <PaginationControls numRows={data.length} table={table}/>
          </div>
        </div>
      </div>
    </div>
  )
}