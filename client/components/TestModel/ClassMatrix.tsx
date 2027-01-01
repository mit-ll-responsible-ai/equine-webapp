// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { sum } from "d3"

import styles from "./TestModel.module.scss"

type Props = {
  confusionMatrix: number[][], //a row for each true class and a column for each predicted class
  inputs: string, //such as "pictures"
  labels: string[], //of the rows and the columns
}

const TITLE = "All classes (confusion matrix)"
const MAX_CHARACTERS = 100 //of all the column headings together, if they are horizontal

/** What a model said about the inputs of each class */
export default function ClassMatrix({confusionMatrix, inputs, labels}: Props) {
  const isVertical = labels.join("").length > MAX_CHARACTERS
  return (
    <details open>
      <summary>{TITLE}</summary>
      <p>Each line counts what the model said about the {inputs} of one class: its right answers are green, on the diagonal from the top left, and its mistakes are orange.</p>
      <div aria-label={TITLE} className={styles.scroller} role="region" tabIndex={0}>
        <table className={`${styles.matrix} ${isVertical ? styles.vertical : ""}`}>
          <thead>
            <tr>
              <th scope="col">True class</th>
              {labels.map(label => <th key={label} scope="col"><div>{label}</div></th>)}
              <th scope="col">Right answers</th>
            </tr>
          </thead>
          <tbody>
            {confusionMatrix.map((row, i) => {
              const total = sum(row)
              return (
                <tr key={labels[i]}>
                  <th scope="row"><div>{labels[i]}</div></th>
                  {row.map((count, j) => (
                    <td key={labels[j]} className={count === 0 ? styles.zero : i === j ? styles.right : styles.wrong} style={{"--strength": Math.sqrt(count/(total || 1))} as React.CSSProperties}>{count}</td>
                  ))}
                  <td>{total ? `${row[i]} of ${total}` : "none"}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </details>
  )
}
