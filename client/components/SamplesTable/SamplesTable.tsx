// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { useCallback, useEffect, useId } from "react"
import { flushSync } from "react-dom"
import Link from "next/link"
import Button from "react-bootstrap/Button"
import OverlayTrigger from "react-bootstrap/OverlayTrigger"
import Tooltip from "react-bootstrap/Tooltip"
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome"
import { faDownload, faSort, faSortDown, faSortUp } from "@fortawesome/free-solid-svg-icons"

import { formatPercent } from "@/components/ScatterUQ/SampleConditionText"
import Verdict from "@/components/Verdict/Verdict"
import useSampleTable, { COLUMN_NAMES } from "@/hooks/useSampleTable"
import type { SampleType } from "@/redux/inferenceSettings"
import getMostLikelyClass from "@/utils/getMostLikelyClass"
import getRunnerUp from "@/utils/getRunnerUp"
import getSampleNumber from "@/utils/getSampleNumber"

import styles from "./SamplesTable.module.scss"

type Props = ReturnType<typeof useSampleTable> & {
  classConfidenceThreshold: number,
  downloadSamples?: () => void, //downloads the samples of the table
  getUrl: (sample: SampleType) => string, //the address of a sample
  inDistributionThreshold: number,
  modelType?: string,
  renderInput?: (sample: SampleType) => React.ReactNode, //shows a sample below its number
  numSamples: number, //also counts the samples that the table does not show
}

/** A row for each sample, sorted by the column whose heading was clicked last */
export default function SamplesTable({
  classConfidenceThreshold,
  downloadSamples,
  getUrl,
  inDistributionThreshold,
  limit,
  modelType,
  numSamples,
  placeRef,
  renderInput,
  rows,
  setLimit,
  setSorting,
  sorting,
  sortingText,
}: Props) {
  const id = useId()

  //return to the last place when the table comes back
  const restorePlace = useCallback((table: HTMLElement | null) => {
    if(!table) return
    document.getElementById("app")!.scrollTop = placeRef.current.scrollTop
    document.getElementById(placeRef.current.focusedId)?.focus({preventScroll: true})
  }, [placeRef])

  //save the place whenever the user moves on the page
  useEffect(() => {
    const page = document.getElementById("app")!
    const savePlace = () => { placeRef.current = {focusedId: document.activeElement?.id || "", scrollTop: page.scrollTop} }
    const events = ["focusin", "scroll"]
    events.forEach(event => page.addEventListener(event, savePlace))
    return () => events.forEach(event => page.removeEventListener(event, savePlace))
  }, [placeRef])

  const showMore = () => {
    flushSync(() => setLimit(2*limit))
    document.getElementById(`sample-${getSampleNumber(rows[limit].sample)}`)?.focus() //the first new row
  }

  return (
    <div className="box" ref={restorePlace}>
      {downloadSamples && (
        <span style={{float: "right"}}>
          <OverlayTrigger
            overlay={
              <Tooltip id="downloadFilteredDataTooltip">
                Download filtered data as JSON file
              </Tooltip>
            }
            placement="top"
          >
            <Button aria-label="Download filtered data as JSON file" variant="secondary" onClick={downloadSamples}><FontAwesomeIcon icon={faDownload}/></Button>
          </OverlayTrigger>
        </span>
      )}

      <h2 id={`${id}-heading`}>Samples</h2>
      <p role="status">
        {rows.length} of {numSamples} samples, {sortingText}.
        {rows.length > limit && ` The first ${limit} are shown.`}
      </p>
      {rows.length === 0 && <p><b>No sample passes the filters and your choice on the map.</b> Select more filters, or show all samples on the map.</p>}

      {rows.length > 0 && <table aria-labelledby={`${id}-heading`} className={styles.samplesTable} role="table">
        <thead role="rowgroup">
          <tr role="row">
            {COLUMN_NAMES.map(column => {
              const isSorted = column === sorting.column
              return (
                <th key={column} aria-sort={!isSorted ? undefined : sorting.isDescending ? "descending" : "ascending"} role="columnheader" scope="col">
                  <button className="btn" onClick={() => setSorting({column, isDescending: isSorted && !sorting.isDescending})} type="button">
                    {column} <FontAwesomeIcon icon={!isSorted ? faSort : sorting.isDescending ? faSortDown : faSortUp}/>
                  </button>
                </th>
              )
            })}
          </tr>
        </thead>

        <tbody role="rowgroup">
          {rows.slice(0, limit).map(({sample, sampleCondition}) => {
            const number = getSampleNumber(sample)
            const label = getMostLikelyClass(sample)
            const runnerUp = getRunnerUp(sample)
            return (
              <tr key={number} role="row">
                <th role="rowheader" scope="row"><Link href={getUrl(sample)} id={`sample-${number}`} prefetch={false}>Sample {number}</Link>{renderInput?.(sample)}</th>
                <td role="cell"><Verdict condition={sampleCondition} modelType={modelType}/></td>
                <td role="cell" data-name="Most likely class">{label}</td>
                <td role="cell" data-name="Confidence">{formatPercent(sample.classProbabilities[label], classConfidenceThreshold)}</td>
                <td role="cell" data-name="Runner-up">{runnerUp && `${runnerUp} (${formatPercent(sample.classProbabilities[runnerUp], classConfidenceThreshold)})`}</td>
                <td role="cell" data-name="Outlier score">{formatPercent(sample.ood, inDistributionThreshold)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>}

      {rows.length > limit && <Button className="mt-3" onClick={showMore} variant="secondary">Show {Math.min(limit, rows.length - limit)} more samples</Button>}
    </div>
  )
}
