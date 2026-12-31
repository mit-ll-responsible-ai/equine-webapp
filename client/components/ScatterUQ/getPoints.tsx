// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import type { ReactNode } from 'react'
import type { ScaleLinear } from 'd3'

import getMostLikelyClass from '@/utils/getMostLikelyClass'

import { InferenceExampleMessage, PrototypeMessage, TrainingLabelMessage } from './PointDetails'
import type { Coordinate2DType, ScatterUQDataProps } from './types'

//label is the class that a panel with the message shows, and imageSrc is undefined for table data
export type Point = { imageSrc?: string, label: string, msg: ReactNode, name: string, x: number, y: number }

type Args = Omit<ScatterUQDataProps, "continuity" | "scree" | "srho" | "stress" | "trustworthiness"> & {
  modelType?: string,
  scaleX: ScaleLinear<number, number>,
  scaleY: ScaleLinear<number, number>,
}

/** @returns the samples, and the training examples and the prototype of each label, with their pixels and what a panel shows of them */
export default function getPoints({
  getInferenceSampleImageSrc,
  getInferenceSampleTabularData,
  getSupportExampleImageSrc,
  getSupportExampleTabularData,
  inputDataType,
  modelType,
  prototypeSupportEmbeddings,
  sampleConditions,
  samples,
  scaleX,
  scaleY,
  structuredEmbeddings,
}: Args) {
  const labels = prototypeSupportEmbeddings.getPrototypeSupportEmbeddings
  const isImage = inputDataType === "Image" || inputDataType === "Video"
  const getPixels = ({x, y}: Coordinate2DType) => ({x: scaleX(x), y: scaleY(y)})

  return {
    prototypes: labels.map(({label}, labelIdx): Point => ({
      ...getPixels(structuredEmbeddings.labels[labelIdx].prototype),
      label,
      msg: <PrototypeMessage label={label} modelType={modelType}/>,
      name: `${modelType === "EquineProtonet" ? "Prototype" : "Class average"} of ${label}`,
    })),
    samples: (sampleConditions && samples || []).map((sample, i): Point => ({
      ...getPixels(structuredEmbeddings.samples[i]),
      imageSrc: isImage ? getInferenceSampleImageSrc(sample.inputData.dataIndex) : undefined,
      label: getMostLikelyClass(sample),
      msg: <InferenceExampleMessage
        getInferenceSampleImageSrc={getInferenceSampleImageSrc}
        getInferenceSampleTabularData={getInferenceSampleTabularData}
        inputDataType={inputDataType}
        modelType={modelType}
        sample={sample}
        sampleCondition={sampleConditions![i]}
      />,
      name: `Sample, most likely ${getMostLikelyClass(sample)}`,
    })),
    trainingExamples: labels.map(({label, trainingExamples}, labelIdx) => trainingExamples.map((example, i): Point => ({
      ...getPixels(structuredEmbeddings.labels[labelIdx].trainingExamples[i]),
      imageSrc: isImage ? getSupportExampleImageSrc(example.inputData.dataIndex) : undefined,
      label,
      msg: <TrainingLabelMessage
        getSupportExampleImageSrc={getSupportExampleImageSrc}
        getSupportExampleTabularData={getSupportExampleTabularData}
        inputDataType={inputDataType}
        label={label}
        sample={example}
      />,
      name: `Training example of ${label}`,
    }))),
  }
}
