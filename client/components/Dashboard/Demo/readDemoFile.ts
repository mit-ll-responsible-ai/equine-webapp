// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { restructureVectors } from "@/components/ScatterUQ/ScatterUQDataWrapper"
import type { FeatureDataQuery } from "@/components/ScatterUQ/types"
import type { DimensionalityReductionQuery, FeatureData, GetPrototypeSupportEmbeddingsQuery } from "@/graphql/generated"
import type { InputDataType, SampleType } from "@/redux/inferenceSettings"
import determineSampleCondition from "@/utils/determineSampleCondition"
import { getRelevantPrototypeSupportEmbeddingsForSample } from "@/utils/getRelevantPrototypeSupportEmbeddingsForSample"

//the thresholds of the demo page, from 0 to 100
export const CLASS_CONFIDENCE_THRESHOLD = 70
export const IN_DISTRO_THRESHOLD = 95

//what make_demo_data.py writes: the server's answers to the dashboard
export type DemoFile = {
  name: string,
  description: string,
  modelType: string,
  samples: SampleType[],
  classes: GetPrototypeSupportEmbeddingsQuery["getPrototypeSupportEmbeddings"],
  plots: DimensionalityReductionQuery["dimensionalityReduction"][][], //for each sample, the plots with its one and its two likeliest classes
  sampleInputs: string[] | FeatureData[], //image URLs or measurements
  supportInputs: string[] | FeatureData[],
}

/** Convert a demo file to an example of the demo page, with the dashboard's own functions */
export default function readDemoFile(file: DemoFile) {
  const sampleConditions = file.samples.map(sample => determineSampleCondition(sample, CLASS_CONFIDENCE_THRESHOLD, IN_DISTRO_THRESHOLD))
  return {
    ...file,
    inputDataType: (typeof file.sampleInputs[0] === "string" ? "Image" : "Tabular") as InputDataType,
    globalUmapData: {sampleConditions, samples: file.samples},
    scatterUqData: file.samples.map((sample, i) => {
      const prototypeSupportEmbeddings = getRelevantPrototypeSupportEmbeddingsForSample(sample, sampleConditions[i], {getPrototypeSupportEmbeddings: file.classes})
      const classes = prototypeSupportEmbeddings.getPrototypeSupportEmbeddings
      const {embeddings, ...metrics} = file.plots[i][classes.length - 1]
      const structuredEmbeddings = restructureVectors(embeddings as [number, number][], classes, [sample], [sampleConditions[i]], IN_DISTRO_THRESHOLD)
      return {...metrics, inDistributionThreshold: IN_DISTRO_THRESHOLD, prototypeSupportEmbeddings, sampleConditions: [sampleConditions[i]], samples: [sample], structuredEmbeddings}
    }),
    getInferenceSampleImageSrc: (dataIndex: number) => file.sampleInputs[dataIndex] as string,
    getInferenceSampleTabularData: (dataIndex: number): FeatureDataQuery => ({queryKey: ["DemoSample", {dataIndex, name: file.name}], queryFn: async () => file.sampleInputs[dataIndex] as FeatureData}),
    getSupportExampleImageSrc: (dataIndex: number) => file.supportInputs[dataIndex] as string,
    getSupportExampleTabularData: (dataIndex: number): FeatureDataQuery => ({queryKey: ["DemoSupportExample", {dataIndex, name: file.name}], queryFn: async () => file.supportInputs[dataIndex] as FeatureData}),
  }
}
