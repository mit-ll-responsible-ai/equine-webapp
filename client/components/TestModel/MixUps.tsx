// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { useState } from "react"
import { flushSync } from "react-dom"
import { sum } from "d3"
import Button from "react-bootstrap/Button"

import RenderInput from "@/components/ScatterUQ/RenderInput"
import { formatPercent } from "@/components/ScatterUQ/SampleConditionText"
import { INPUTS, countInputs } from "@/components/Training/LabeledDataFormat"
import Verdict from "@/components/Verdict/Verdict"
import { InputType, TestModelMutation } from "@/graphql/generated"
import type { InputDataType } from "@/redux/inferenceSettings"
import { useAppSelector } from "@/redux/reduxHooks"
import type { SAMPLE_CONDITIONS } from "@/utils/determineSampleCondition"
import getInferenceSampleUrl from "@/utils/getInferenceSampleUrl"

import styles from "./TestModel.module.scss"

type Result = TestModelMutation["testModel"]

export type TestedSample = Result["samples"][number] & {condition: SAMPLE_CONDITIONS}

type Props = {
  classConfidenceThreshold: number,
  inputDataType: InputDataType,
  inputType: InputType,
  modelType: string,
  result: Result,
  samples: TestedSample[],
}

const MAX_MIX_UPS = 5 //in the list
const NUM_EXAMPLES = 12 //that the page shows at first, and with each click on the button below them

/** The classes that a model takes for others most often, with the examples of each such mix-up */
export default function MixUps({result: {confusionMatrix, numTestExamples, runId}, ...props}: Props) {
  const [shown, setShown] = useState<string>() //the name of the mix-up whose examples are shown

  const mixUps = confusionMatrix.flatMap((row, i) => row.map((count, j) => {
    const {label: trueLabel, numExamples} = numTestExamples[i]
    const {label: predictedLabel} = numTestExamples[j]
    return {count, name: `${trueLabel} taken for ${predictedLabel}`, numExamples, predictedLabel, trueLabel}
  }).filter(({count}, j) => i !== j && count > 0)).sort((a, b) => b.count - a.count)
  const others = mixUps.slice(MAX_MIX_UPS)

  if(mixUps.length === 0) return <p>Nothing: all the {INPUTS[props.inputType].name} got their right class.</p>
  return (
    <>
      <ol>
        {mixUps.slice(0, MAX_MIX_UPS).map(({count, name, numExamples, predictedLabel, trueLabel}) => (
          <li key={name}>
            <b>{trueLabel}</b> taken for <b>{predictedLabel}</b>: {count} of {numExamples}{" "}
            <button aria-expanded={name === shown} className="btn btn-link align-baseline p-0" onClick={() => setShown(name === shown ? undefined : name)} type="button">
              See them<span className="visually-hidden">: {name}</span>
            </button>
          </li>
        ))}
      </ol>
      {others.length > 0 && <p>There {others.length === 1 ? "is 1 other mix-up" : `are ${others.length} other mix-ups`}, of {countInputs(sum(others, ({count}) => count), props.inputType)} in all.</p>}
      {mixUps.filter(({name}) => name === shown).map(({name, predictedLabel, trueLabel}) => (
        <Examples key={name} {...props} name={name} runId={runId} isOfMixUp={sample => sample.trueLabel === trueLabel && sample.predictedLabel === predictedLabel}/>
      ))}
    </>
  )
}

const focus = (element: HTMLElement | null) => element?.focus()

/** The examples of a mix-up, with a heading that gets the focus */
function Examples({classConfidenceThreshold, inputDataType, inputType, isOfMixUp, modelType, name, runId, samples}: Omit<Props, "result"> & {
  isOfMixUp: (sample: TestedSample) => boolean,
  name: string,
  runId: number,
}) {
  const [limit, setLimit] = useState<number>(NUM_EXAMPLES)
  const serverUrl = useAppSelector(state => state.uiSettings.serverUrl)
  const isTable = inputType === InputType.Table
  const examples = samples.filter(isOfMixUp)

  const showMore = () => {
    flushSync(() => setLimit(limit + NUM_EXAMPLES))
    document.getElementById(`example-${examples[limit].inputData.dataIndex}`)?.focus() //the first new one
  }

  return (
    <div className={styles.examples}>
      <h4 ref={focus} tabIndex={-1}>{name}</h4>
      {isTable && <p>Row 1 is the first row of data.</p>}
      <ul>
        {examples.slice(0, limit).map(({condition, confidence, inputData: {dataIndex, file}}) => (
          <li key={dataIndex} id={`example-${dataIndex}`} tabIndex={-1}>
            {inputDataType !== "Tabular" && <RenderInput dataIndex={dataIndex} getInferenceSampleImageSrc={index => getInferenceSampleUrl(serverUrl, inputDataType, runId, index)} inputDataType={inputDataType}/>}
            <div>{isTable && `Row ${dataIndex - samples.findIndex(({inputData}) => inputData.file === file) + 1} of `}{file}</div>
            <div>{formatPercent(confidence, classConfidenceThreshold)} confident</div>
            <Verdict condition={condition} modelType={modelType}/>
          </li>
        ))}
      </ul>
      {examples.length > limit && <Button onClick={showMore} variant="secondary">Show {Math.min(NUM_EXAMPLES, examples.length - limit)} more</Button>}
    </div>
  )
}
