// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import type { SampleType } from "@/redux/inferenceSettings"
import getMostLikelyClass from "./getMostLikelyClass"

export enum SAMPLE_CONDITIONS { //the model thinks that this sample is
  IN_DISTRO_CONFIDENT="IN_DISTRO_CONFIDENT", //in distribution and part of the class(es)
  CLASS_CONFUSION="CLASS_CONFUSION", //in distribution but not sure which class
  OOD="OOD", //out of distribution
}

/**
 * This function determines which condition the sample is in, ie which of SAMPLE_CONDITIONS
 * @param sample                    a sample with its class probabilities and outlier score
 * @param classConfidenceThreshold  0 - 100 value set by the user, no sample is confident at 100
 * @param inDistributionThreshold   0 - 100 value set by the user, no sample is out of distribution at 100
 * @returns                         one of SAMPLE_CONDITIONS
 */
export default function determineSampleCondition(sample: SampleType, classConfidenceThreshold: number, inDistributionThreshold: number):SAMPLE_CONDITIONS {
  if(sample.ood >= inDistributionThreshold/100 && inDistributionThreshold < 100) {
    return SAMPLE_CONDITIONS.OOD
  }
  const confidence = sample.classProbabilities[getMostLikelyClass(sample)]
  if(confidence >= classConfidenceThreshold/100 && classConfidenceThreshold < 100) {
    return SAMPLE_CONDITIONS.IN_DISTRO_CONFIDENT
  }
  return SAMPLE_CONDITIONS.CLASS_CONFUSION
}
