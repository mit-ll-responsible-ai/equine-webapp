// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { SAMPLE_CONDITIONS } from "./determineSampleCondition"

/**
 * @param condition the condition of a sample
 * @param modelType the type of the model from its summary, undefined if it is not known
 * @returns         the name of the verdict on the sample
 */
export default function getVerdictName(condition: SAMPLE_CONDITIONS, modelType?: string) {
  switch(condition) {
    case SAMPLE_CONDITIONS.IN_DISTRO_CONFIDENT:
      return "Confident"
    case SAMPLE_CONDITIONS.CLASS_CONFUSION:
      return "Between classes"
    default: //SAMPLE_CONDITIONS.OOD, whose meaning depends on the outlier score of the model
      if(modelType === "EquineProtonet") return "Unfamiliar"
      if(modelType === "EquineGP") return "Spread over classes"
      return "Outlier"
  }
}
