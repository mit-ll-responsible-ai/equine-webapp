// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { SAMPLE_CONDITIONS } from "@/utils/determineSampleCondition"
import getOutlierMeaning from "@/utils/getOutlierMeaning"
import getVerdictName from "@/utils/getVerdictName"

/** What each verdict means, with the names of the ScatterUQ paper */
export default function VerdictHelp({modelType}: {modelType?: string}) {
  return (
    <>
      <p>Each sample counts for its most likely class.</p>
      <p><b>Confident:</b> the class confidence reaches your threshold and the outlier score is within your tolerance.</p>
      <p><b>Between classes:</b> the outlier score is within your tolerance, but no class reaches your threshold. The ScatterUQ paper calls this class confusion.</p>
      <p><b>{getVerdictName(SAMPLE_CONDITIONS.OOD, modelType)}:</b> the outlier score reaches your tolerance. {getOutlierMeaning(modelType)}</p>
    </>
  )
}
