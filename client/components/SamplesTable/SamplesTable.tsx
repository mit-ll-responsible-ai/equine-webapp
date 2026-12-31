// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { useId } from "react"
import { flushSync } from "react-dom"
import Button from "react-bootstrap/Button"
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome"
import { faSort, faSortDown, faSortUp } from "@fortawesome/free-solid-svg-icons"

import { formatPercent } from "@/components/ScatterUQ/SampleConditionText"
import Verdict from "@/components/Verdict/Verdict"
import useSampleTable, { COLUMN_NAMES } from "@/hooks/useSampleTable"
import getMostLikelyClass from "@/utils/getMostLikelyClass"
import getRunnerUp from "@/utils/getRunnerUp"
import getSampleNumber from "@/utils/getSampleNumber"

import styles from "./SamplesTable.module.scss"

type Props = ReturnType<typeof useSampleTable> & {
  classConfidenceThreshold: number,
  inDistributionThreshold: number,
  modelType?: string,
  numSamples: number, //also counts the samples that the table does not show
}

/** A row for each sample, sorted by the column whose heading was clicked last */
export default function SamplesTable({
  classConfidenceThreshold,
  inDistributionThreshold,
  limit,
  modelType,
  numSamples,
  rows,
  setLimit,
  setSorting,
  sorting,
}: Props) {
  const id = useId()
  const direction = sorting.isDescending ? "descending" : "ascending"

  const showMore = () => {
    flushSync(() => setLimit(2*limit))
    document.getElementById(`sample-${getSampleNumber(rows[limit].sample)}`)?.focus() //the first new row
  }

  return (
    <>
      <h3 id={`${id}-heading`}>Samples</h3>
      <p role="status">
        {rows.length} of {numSamples} samples, sorted by {sorting.column.toLowerCase()}, {direction}.
        {rows.length > limit && ` The first ${limit} are shown.`}
      </p>
      {rows.length === 0 && <p><b>No sample passes the filters and your choice on the map.</b> Select more filters, or show all samples on the map.</p>}

      {rows.length > 0 && <table aria-labelledby={`${id}-heading`} className={styles.samplesTable}>
        <thead>
          <tr>
            {COLUMN_NAMES.map(column => {
              const isSorted = column === sorting.column
              return (
                <th key={column} aria-sort={isSorted ? direction : undefined} scope="col">
                  <button className="btn" onClick={() => setSorting({column, isDescending: isSorted && !sorting.isDescending})} type="button">
                    {column} <FontAwesomeIcon icon={!isSorted ? faSort : sorting.isDescending ? faSortDown : faSortUp}/>
                  </button>
                </th>
              )
            })}
          </tr>
        </thead>

        <tbody>
          {rows.slice(0, limit).map(({sample, sampleCondition}) => {
            const number = getSampleNumber(sample)
            const label = getMostLikelyClass(sample)
            const runnerUp = getRunnerUp(sample)
            return (
              <tr key={number}>
                <th scope="row"><span id={`sample-${number}`} tabIndex={-1}>Sample {number}</span></th>
                <td><Verdict condition={sampleCondition} modelType={modelType}/></td>
                <td data-name="Most likely class">{label}</td>
                <td data-name="Confidence">{formatPercent(sample.classProbabilities[label], classConfidenceThreshold)}</td>
                <td data-name="Runner-up">{runnerUp && `${runnerUp} (${formatPercent(sample.classProbabilities[runnerUp], classConfidenceThreshold)})`}</td>
                <td data-name="Outlier score">{formatPercent(sample.ood, inDistributionThreshold)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>}

      {rows.length > limit && <Button className="mt-3" onClick={showMore} variant="secondary">Show {Math.min(limit, rows.length - limit)} more samples</Button>}
    </>
  )
}
