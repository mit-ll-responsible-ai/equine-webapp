// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { memo } from "react"

import ScatterUQ from "@/components/ScatterUQ/ScatterUQ"
import ScatterUQDataWrapper from "@/components/ScatterUQ/ScatterUQDataWrapper"
import type { GetPrototypeSupportEmbeddingsQuery } from "@/graphql/generated"
import type { SampleRow } from "@/hooks/useSampleTable"
import type { InputDataType } from "@/redux/inferenceSettings"
import { getRelevantPrototypeSupportEmbeddingsForSample } from "@/utils/getRelevantPrototypeSupportEmbeddingsForSample"

type Props = {
  inDistributionThreshold: number,
  inputDataType: InputDataType,
  modelName: string,
  modelType?: string,
  prototypeSupportEmbeddings: GetPrototypeSupportEmbeddingsQuery,
  rows: SampleRow[],
  runId: number,
  serverUrl: string,
}

/** A plot of these samples and the training examples of their classes. It is drawn again only if its props change */
const GlobalPlot = memo(function GlobalPlot({inDistributionThreshold, inputDataType, modelName, modelType, prototypeSupportEmbeddings, rows, runId, serverUrl}: Props) {
  //Each sample has its one or two relevant prototypeSupportEmbeddings.
  //We need to merge all of them together for the global plot.
  //This is basically a set merging operation.
  const mergedPrototypeSupportEmbeddings = Object.values(
    rows.reduce((acc,d) => {
      getRelevantPrototypeSupportEmbeddingsForSample(d.sample, d.sampleCondition, prototypeSupportEmbeddings, modelType).getPrototypeSupportEmbeddings.forEach(pse => {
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
      sampleConditions={rows.map(d => d.sampleCondition)}
      prototypeSupportEmbeddings={{
        getPrototypeSupportEmbeddings: mergedPrototypeSupportEmbeddings
      }}
      runId={runId}
      samples={rows.map(d => d.sample)}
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
})

export default GlobalPlot
