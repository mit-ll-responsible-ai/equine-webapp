// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { SAMPLE_CONDITIONS } from "@/utils/determineSampleCondition"
import getVerdictName from "@/utils/getVerdictName"

import styles from "./Verdict.module.scss"

type Props = {
  condition: SAMPLE_CONDITIONS,
  modelType?: string,
}

/** The mark and the name of a verdict */
export default function Verdict({condition, modelType}: Props) {
  return (
    <span>
      <span aria-hidden className={`${styles.mark} ${styles[condition]}`}/>&nbsp;{getVerdictName(condition, modelType)}
    </span>
  )
}
