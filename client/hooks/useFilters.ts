// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { useEffect, useState } from "react"
import { ClassProbabilitiesType, SampleType } from "@/redux/inferenceSettings"
import determineSampleCondition, { SAMPLE_CONDITIONS } from "@/utils/determineSampleCondition"
import getMostLikelyClass from "@/utils/getMostLikelyClass"

export default function useFilters(labels: string[]) {
  const [filters, setFilters] = useState<string[]>([])

  //if the labels change, select all the filters
  useEffect(() => { setFilters([...labels]) }, [labels])

  const toggleFilter = (label:string) => {
    if(label) {
      const set = new Set(filters)
      if(set.has(label)) {
        set.delete(label)
      }
      else {
        set.add(label)
      }
      setFilters(Array.from(set))
    }
  }

  return { filters, setFilters, toggleFilter }
}

//the names of the filters: a class can have the name of a condition
export const getConditionFilter = (condition: SAMPLE_CONDITIONS) => `condition-${condition}`
export const getClassFilter = (label: string) => `class-${label}`

/** @returns the filters for the conditions and the classes of the samples */
export const getFilterLabels = (samples: SampleType[]) => [
  ...Object.values(SAMPLE_CONDITIONS).map(getConditionFilter),
  ...Array.from(new Set(samples.flatMap(s => Object.keys(s.classProbabilities)))).map(getClassFilter),
]

/** @returns whether the filters have both the condition and the most likely class of this sample */
export const sampleMatchesFilters = (filters: string[], sample: SampleType, processedClassProbabilities: ClassProbabilitiesType) => (
  filters.includes(getConditionFilter(determineSampleCondition(processedClassProbabilities))) && filters.includes(getClassFilter(getMostLikelyClass(sample)))
)