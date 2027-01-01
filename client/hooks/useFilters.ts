// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { useState } from "react"
import { SampleType } from "@/redux/inferenceSettings"
import { SAMPLE_CONDITIONS } from "@/utils/determineSampleCondition"
import getMostLikelyClass from "@/utils/getMostLikelyClass"

export default function useFilters(labels: string[]) {
  const [filters, setFilters] = useState<string[]>([])
  const [chosen, setChosen] = useState<Set<SampleType>>(new Set()) //the samples chosen on the map, empty if all samples are shown

  //set the filters and end the choice on the map
  const resetFilters = (labels: string[]) => {
    setFilters([...labels])
    setChosen(new Set())
  }

  //if the labels change, select all the filters
  const [lastLabels, setLastLabels] = useState<string[]>([])
  if(labels !== lastLabels) {
    setLastLabels(labels)
    resetFilters(labels)
  }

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

  return { chosen, filters, setChosen, setFilters: resetFilters, toggleFilter }
}

//the names of the filters: a class can have the name of a condition
export const getConditionFilter = (condition: SAMPLE_CONDITIONS) => `condition-${condition}`
export const getClassFilter = (label: string) => `class-${label}`

/** @returns the filters for the conditions and the classes of the samples */
export const getFilterLabels = (samples: SampleType[]) => [
  ...Object.values(SAMPLE_CONDITIONS).map(getConditionFilter),
  ...Array.from(new Set(samples.flatMap(s => Object.keys(s.classProbabilities)))).map(getClassFilter),
]

/** @returns whether the filters have both the condition and the most likely class of this sample, and it is chosen if any sample is */
export const sampleMatchesFilters = (filters: string[], sample: SampleType, sampleCondition: SAMPLE_CONDITIONS, chosen?: Set<SampleType>) => (
  filters.includes(getConditionFilter(sampleCondition)) && filters.includes(getClassFilter(getMostLikelyClass(sample)))
  && (!chosen?.size || chosen.has(sample))
)