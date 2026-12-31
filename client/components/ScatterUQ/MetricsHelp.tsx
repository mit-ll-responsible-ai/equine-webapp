// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import InfoTooltip from '@/components/InfoTooltip/InfoTooltip'

import formatConfidence from './formatConfidence'
import type { ScatterUQDataProps } from './types'

type Props = Pick<ScatterUQDataProps, "continuity" | "scree" | "srho" | "stress" | "trustworthiness">

/** A help button with the metrics of the dimensionality reduction */
export default function MetricsHelp({continuity, scree, srho, stress, trustworthiness}: Props) {
  return (
    <InfoTooltip placement='left' tooltipContent={(
      <div style={{textAlign: "left"}}>
        <p><b>Dimensionality Reduction Metrics</b></p>
        <p>Continuity, Spearman&apos;s rank and trustworthiness are best at 1, stress at 0.{scree && " The scree values are the share of the variance along each main direction of the data."}</p>
        <div style={{width: "100%"}}>
          <p style={{marginBottom: "0"}}><b>Continuity:</b> <span style={{float: "right"}}>{formatConfidence(continuity, 5)}</span></p>
          <p style={{marginBottom: "0"}}><b>Stress: &nbsp;</b> <span style={{float: "right"}}>{formatConfidence(stress, 5)}</span></p>
          {scree && <p style={{marginBottom: "0"}}><b>Scree Values:</b>&nbsp;<span style={{float: "right"}}>[{scree.map(s => s.toFixed(2)).join(", ")}]</span></p>}
          <p style={{marginBottom: "0"}}><b>Spearman&apos;s Rank:</b> <span style={{float: "right"}}>{formatConfidence(srho, 5)}</span></p>
          <p style={{marginBottom: "0"}}><b>Trustworthiness:</b> <span style={{float: "right"}}>{formatConfidence(trustworthiness, 5)}</span></p>
        </div>
      </div>
    )}/>
  )
}
