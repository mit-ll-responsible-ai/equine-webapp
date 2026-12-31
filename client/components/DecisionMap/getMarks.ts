// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { sampleMatchesFilters } from "@/hooks/useFilters"
import type { SampleType } from "@/redux/inferenceSettings"
import { SAMPLE_CONDITIONS } from "@/utils/determineSampleCondition"

export type Mark = {
  condition: SAMPLE_CONDITIONS,
  isChosen: boolean,
  matchesFilters: boolean,
  samples: SampleType[],
  x: number,
  y: number,
}

const CELL_SIZE = 16 //pixels

/**
 * Join samples that are close together on the map and look the same
 * @param getPosition  the x and y pixels of a sample
 * @returns            the marks from left to right, each at the average position of its samples. This keeps it on the
 *                     same side of the limits as all of them
 */
export default function getMarks(
  samples: SampleType[],
  getCondition: (sample: SampleType) => SAMPLE_CONDITIONS,
  filters: string[],
  chosen: Set<SampleType>,
  getPosition: (sample: SampleType) => [number, number],
): Mark[] {
  const marks = new Map<string, Mark>()
  samples.forEach(sample => {
    const [x, y] = getPosition(sample)
    const condition = getCondition(sample)
    const isChosen = chosen.has(sample)
    const matchesFilters = sampleMatchesFilters(filters, sample, condition)

    const key = [condition, isChosen, matchesFilters, Math.round(x/CELL_SIZE), Math.round(y/CELL_SIZE)].join()
    const mark = marks.get(key) || {condition, isChosen, matchesFilters, samples: [], x: 0, y: 0}
    mark.samples.push(sample)
    mark.x += (x - mark.x)/mark.samples.length
    mark.y += (y - mark.y)/mark.samples.length
    marks.set(key, mark)
  })
  return Array.from(marks.values()).sort((a, b) => a.x - b.x)
}
