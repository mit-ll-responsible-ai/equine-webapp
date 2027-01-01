// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { ClassCounts, countClass, countVerdict } from "@/components/Dashboard/getClassCounts"
import InfoTooltip from "@/components/InfoTooltip/InfoTooltip"
import Verdict from "@/components/Verdict/Verdict"
import VerdictHelp from "@/components/Verdict/VerdictHelp"
import { SAMPLE_CONDITIONS } from "@/utils/determineSampleCondition"

import styles from "./SamplesBarChart.module.scss"
import verdictStyles from "@/components/Verdict/Verdict.module.scss"

type Props = {
  classCounts: ClassCounts,
  modelType?: string,
}

const CONDITIONS = Object.values(SAMPLE_CONDITIONS)

/** A table of the number of samples for each most likely class and verdict, with a bar in each row */
export default function SamplesBarChart({classCounts, modelType}: Props) {
  const largestCount = Math.max(...Object.values(classCounts).map(countClass))

  return (
    <>
      <h2>
        Number of Samples in Each Class &nbsp;
        <InfoTooltip placement="top" tooltipContent={<VerdictHelp modelType={modelType}/>}/>
      </h2>

      <table className={styles.samplesBarChart}>
        <thead>
          <tr>
            <th scope="col">Most Likely Class</th>
            <td aria-hidden/>
            {CONDITIONS.map(condition => <th key={condition} scope="col"><Verdict condition={condition} modelType={modelType}/></th>)}
          </tr>
        </thead>

        <tbody>
          {Object.entries(classCounts).map(([label, counts]) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td aria-hidden>
                <div className={styles.bars}>
                  {CONDITIONS.filter(condition => counts[condition] > 0).map(condition => (
                    <span key={condition} className={`${verdictStyles.bar} ${verdictStyles[condition]}`} style={{width: `${100*counts[condition]/largestCount}%`}}/>
                  ))}
                </div>
              </td>
              {CONDITIONS.map(condition => <td key={condition}>{counts[condition]}</td>)}
            </tr>
          ))}
        </tbody>

        <tfoot>
          <tr>
            <th scope="row">All classes</th>
            <td aria-hidden/>
            {CONDITIONS.map(condition => <td key={condition}>{countVerdict(classCounts, condition)}</td>)}
          </tr>
        </tfoot>
      </table>
    </>
  )
}
