// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { useMemo, useRef, useState } from "react"
import { ascending } from "d3"

import type { SampleType } from "@/redux/inferenceSettings"
import { SAMPLE_CONDITIONS } from "@/utils/determineSampleCondition"
import getMostLikelyClass from "@/utils/getMostLikelyClass"
import getRunnerUp from "@/utils/getRunnerUp"
import getSampleNumber from "@/utils/getSampleNumber"

export type SampleRow = {sample: SampleType, sampleCondition: SAMPLE_CONDITIONS}

const CONDITIONS = Object.values(SAMPLE_CONDITIONS)

//the names of the columns, and the value that each sorts the rows by
const COLUMNS = {
  "Sample": ({sample}: SampleRow) => getSampleNumber(sample),
  "Verdict": ({sampleCondition}: SampleRow) => CONDITIONS.indexOf(sampleCondition),
  "Most likely class": ({sample}: SampleRow) => getMostLikelyClass(sample),
  "Confidence": ({sample}: SampleRow) => sample.classProbabilities[getMostLikelyClass(sample)],
  "Runner-up": ({sample}: SampleRow) => getRunnerUp(sample),
  "Outlier score": ({sample}: SampleRow) => sample.ood,
}
type Column = keyof typeof COLUMNS
export const COLUMN_NAMES = Object.keys(COLUMNS) as Column[]

/**
 * The state of a table of samples, which stays while the page shows one sample
 * @param rows  the samples of the table in any order. Rows with equal values keep this order
 */
export default function useSampleTable(rows: SampleRow[]) {
  const [limit, setLimit] = useState<number>(50) //the number of rows that the table shows
  const placeRef = useRef({focusedId: "", scrollTop: 0}) //the focus and the scroll position of the page with the table
  const [sorting, setSorting] = useState<{column: Column, isDescending: boolean}>({column: "Sample", isDescending: false})

  const sortedRows = useMemo(() => {
    const values = new Map(rows.map(row => [row, COLUMNS[sorting.column](row)]))
    return [...rows].sort((a, b) => (sorting.isDescending ? -1 : 1)*ascending(values.get(a), values.get(b)))
  }, [rows, sorting])

  const sortingText = `sorted by ${sorting.column.toLowerCase()}, ${sorting.isDescending ? "descending" : "ascending"}`
  return { limit, placeRef, rows: sortedRows, setLimit, setSorting, sorting, sortingText }
}
