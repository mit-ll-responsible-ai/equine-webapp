// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { ClassProbabilitiesType, SampleType } from "@/redux/inferenceSettings"
import determineSampleCondition, { SAMPLE_CONDITIONS } from "@/utils/determineSampleCondition"
import getMostLikelyClass from "@/utils/getMostLikelyClass"

type VerdictCounts = {[condition in SAMPLE_CONDITIONS]: number}
export type ClassCounts = {[label:string]: VerdictCounts}

/**
 * Count the samples of each condition for each class
 * @param samples                       array of samples
 * @param processedClassesProbabilities the processed class probabilities of each sample
 * @returns                             the counts of each class that the samples have. A sample counts for its most likely class
 */
export default function getClassCounts(samples: SampleType[], processedClassesProbabilities: ClassProbabilitiesType[]) {
  const classCounts:ClassCounts = {} //initialize an empty counter

  samples.forEach((sample, i) => { //for each sample
    for(const label in sample.classProbabilities) { //for each class in this sample
      if(classCounts[label] === undefined) { //if we have not encountered this class yet
        classCounts[label] = {IN_DISTRO_CONFIDENT: 0, CLASS_CONFUSION: 0, OOD: 0}
      }
    }

    classCounts[getMostLikelyClass(sample)][determineSampleCondition(processedClassesProbabilities[i])]++
  })

  return classCounts
}

/** @returns the number of samples of a class, given its counts */
export function countClass(counts: VerdictCounts) {
  return Object.values(counts).reduce((sum, count) => sum + count, 0)
}

/** @returns the number of samples of this condition in all classes */
export function countVerdict(classCounts: ClassCounts, condition: SAMPLE_CONDITIONS) {
  return Object.values(classCounts).reduce((sum, counts) => sum + counts[condition], 0)
}
