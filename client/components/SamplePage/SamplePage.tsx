// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { useEffect, useRef } from "react"
import Link from "next/link"

import DocumentTitle from "@/components/DocumentTitle"
import HowToReadPlots from "@/components/ScatterUQ/HowToReadPlots"
import { SampleConditionText, getPossibleClasses } from "@/components/ScatterUQ/SampleConditionText"
import useSampleTable, { SampleRow } from "@/hooks/useSampleTable"
import type { SampleType } from "@/redux/inferenceSettings"
import getSampleNumber from "@/utils/getSampleNumber"
import getVerdictName from "@/utils/getVerdictName"

type Props = {
  classConfidenceThreshold: number,
  getUrl: (sample?: SampleType) => string, //the address of a sample, or of the page with all samples
  inDistributionThreshold: number,
  linkProblem?: string, //why the address does not belong to these samples
  modelType?: string,
  number: string, //the sample that the address names
  renderPlot: (row: SampleRow) => JSX.Element,
  rows: SampleRow[], //all samples
  table: ReturnType<typeof useSampleTable>, //the table that the user comes from
}

/** One sample with its verdict and its plot, and links to the samples before and after it in the table */
export default function SamplePage({getUrl, linkProblem, number, renderPlot, rows, table, ...props}: Props) {
  const row = rows.find(({sample}) => getSampleNumber(sample).toString() === number)
  if(linkProblem || !row) {
    return (
      <div className="box">
        <DocumentTitle title="This link does not open a sample"/>
        <TopHeading>This link does not open a sample</TopHeading>
        <p>{linkProblem || `There is no sample ${number} among the ${rows.length} samples here. Choose one in the table of all samples.`}</p>
        <Link className="btn btn-primary" href={getUrl()}>All samples</Link>
      </div>
    )
  }

  const index = table.rows.indexOf(row)
  const neighbors = {Previous: table.rows[index - 1], Next: table.rows[index + 1]}
  return (
    <div className="box">
      <DocumentTitle title={`Sample ${number}, ${getVerdictName(row.sampleCondition, props.modelType)}: ${getPossibleClasses(row.sample, row.sampleCondition)}`}/>
      <nav aria-label="Samples" className="align-items-center d-flex gap-2 mb-3">
        <Link className="me-auto" href={getUrl()}>All samples</Link>
        {Object.entries(neighbors).map(([name, neighbor]) => (
          <Link key={name} aria-disabled={!neighbor} className={`btn btn-outline-secondary ${neighbor ? "" : "disabled"}`} href={getUrl((neighbor || row).sample)} prefetch={false} replace>{name}</Link>
        ))}
      </nav>

      <TopHeading>Sample {number}</TopHeading>
      <p>{index < 0 ? "Not in the table, because of the filters or your choice on the map." : `${index + 1} of ${table.rows.length} in the table, ${table.sortingText}.`}{row.sample.inputData.file && ` From the file ${row.sample.inputData.file}.`}</p>
      <SampleConditionText {...props} condition={row.sampleCondition} sample={row.sample}/>
      <p>{props.modelType === "EquineGP" ? "The plot is flat, so only the distances from the sample are exact." : "The plot is flat, so distances in it are only approximate."} The panel with a training example first shows the one that is really closest to the sample for the model.</p>
      <HowToReadPlots modelType={props.modelType}/>
      {renderPlot(row)}
    </div>
  )
}

/** The heading of a page that opens at its top, with the focus on the heading */
function TopHeading({children}: {children: React.ReactNode}) {
  const ref = useRef<HTMLHeadingElement | null>(null)
  useEffect(() => {
    document.getElementById("app")!.scrollTop = 0
    ref.current?.focus()
  }, [])
  return <h1 ref={ref} tabIndex={-1}>{children}</h1>
}
