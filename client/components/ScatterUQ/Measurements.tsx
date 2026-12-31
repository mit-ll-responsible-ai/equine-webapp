// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { memo, useId } from "react"
import { useQueries } from "@tanstack/react-query"
import { extent } from "d3"

import type { FeatureData } from "@/graphql/generated"
import type { SampleType } from "@/redux/inferenceSettings"

import type { ScatterUQDataProps } from "./types"

import styles from "./Measurements.module.scss"

type Props = Pick<ScatterUQDataProps, "getInferenceSampleTabularData" | "getSupportExampleTabularData" | "prototypeSupportEmbeddings"> & {
  sample: SampleType,
}

/** The measurements of a sample beside their ranges in the training examples of a plot */
export default memo(function Measurements({getInferenceSampleTabularData, getSupportExampleTabularData, prototypeSupportEmbeddings, sample}: Props) {
  const id = useId()
  const classes = prototypeSupportEmbeddings.getPrototypeSupportEmbeddings.filter(({trainingExamples}) => trainingExamples.length > 0)
  const queries = useQueries({queries: [
    getInferenceSampleTabularData(sample.inputData.dataIndex),
    ...classes.flatMap(({trainingExamples}) => trainingExamples.map(({inputData}) => getSupportExampleTabularData(inputData.dataIndex))),
  ].map(query => ({...query, retry: false, staleTime: Infinity}))})

  const error = queries.find(query => query.error)?.error as Error | undefined
  if(error) return <p>Error: {error.message}</p>
  if(queries.some(query => query.isLoading)) return <p>Loading the measurements...</p>
  const [sampleData, ...exampleData] = queries.map(query => query.data!)

  let start = 0
  const examplesOfClasses = classes.map(({trainingExamples}) => exampleData.slice(start, start += trainingExamples.length))
  const rows = getRows(sampleData, examplesOfClasses)
  const names = classes.map(({label, trainingExamples: {length}}) => length === 1 ? `only ${label} example` : `${length} ${label} examples`)

  return (
    <div className="mt-4">
      <h2 id={id}>Measurements</h2>
      <p>
        {names.map((name, i) => {
          const count = rows.filter(row => row.ranges[i].side).length
          const subject = rows.length === 1 ? `The measurement is ${count ? "outside" : "within"}` : `${count || "None"} of the ${rows.length} measurements ${count > 1 ? "are" : "is"} outside`
          return <span key={name}>{subject} the range of the {name} in the plot. </span>
        })}
        {rows.some(({ranges}) => ranges.some(({side}) => side)) && "The ones outside come first. "}This compares only the data: it is not the reason for the verdict, and the training data can have more examples than the plot.
      </p>
      <table aria-labelledby={id} className={styles.measurements} role="table">
        <thead role="rowgroup">
          <tr role="row">
            <th role="columnheader" scope="col">Measurement</th>
            <th role="columnheader" scope="col">This sample</th>
            {names.map((name, i) => <th key={name} role="columnheader" scope="col">{examplesOfClasses[i].length === 1 ? `The ${name}` : `Range of ${name}`}</th>)}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map(({name, ranges, value}, i) => (
            <tr key={i} role="row">
              <th role="rowheader" scope="row">{name}</th>
              <td role="cell"><b>{value}</b></td>
              {ranges.map(({side, text}, j) => (
                <td key={j} data-name={classes[j].label} role="cell">{text}{side && <b> <span aria-hidden>{side === "above" ? "▲" : "▼"}</span> sample is {side}</b>}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
})

/** @returns each measurement of the sample and its range in each class, the ones that are outside of the most ranges first */
function getRows(sample: FeatureData, examplesOfClasses: FeatureData[][]) {
  return sample.columnHeaders.map((name, i) => {
    const read = ({featureData}: FeatureData) => Math.fround(featureData[i]) //the 32 bits that a model reads
    const value = read(sample)
    const ranges = examplesOfClasses.map(examples => extent(examples, read) as [number, number])
    const texts = formatNumbers([value, ...ranges.flat()])
    return {
      name,
      ranges: ranges.map(([min, max]) => ({
        side: value < min ? "below" : value > max ? "above" : undefined,
        text: min === max ? texts.get(min) : `${texts.get(min)} to ${texts.get(max)}`,
      })),
      value: texts.get(value),
    }
  }).sort((a, b) => b.ranges.filter(({side}) => side).length - a.ranges.filter(({side}) => side).length)
}

/** Write numbers with 4 significant digits, or as many more as it takes to tell them apart */
function formatNumbers(numbers: number[], digits=4): Map<number, string> {
  const rounded = numbers.map(n => round(n, digits))
  if(new Set(rounded).size < new Set(numbers).size) return formatNumbers(numbers, digits + 1)
  return new Map(numbers.map((n, i) => [n, formatNumber(rounded[i])]))
}

/** Round a number to these significant digits, but keep the digits before the point of a number below 1e9 */
function round(n: number, digits: number) {
  const size = Math.abs(n)
  return Number(n.toPrecision(size < 1e9 ? Math.max(digits, `${Math.trunc(size)}`.length) : digits))
}

function formatNumber(n: number) {
  const size = Math.abs(n)
  return (size < 0.001 && size > 0) || size >= 1e9 ? n.toExponential() : n.toLocaleString("en", {maximumSignificantDigits: 17})
}
