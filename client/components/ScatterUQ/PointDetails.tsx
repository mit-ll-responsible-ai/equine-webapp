// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import type { Sample } from '@/graphql/generated'
import type { InputDataType, SampleType } from '@/redux/inferenceSettings'

import Verdict from '@/components/Verdict/Verdict'
import { SAMPLE_CONDITIONS } from '@/utils/determineSampleCondition'
import getClassAverageName from '@/utils/getClassAverageName'
import getMostLikelyClass from '@/utils/getMostLikelyClass'

import RenderInput from './RenderInput'
import formatConfidence from './formatConfidence'
import type { ScatterUQDataProps } from './types'

import styles from "./ScatterUQ.module.scss"

export const TrainingLabelMessage = ({
  getSupportExampleImageSrc,
  getSupportExampleTabularData,
  inputDataType,
  label,
  sample,
}:{
  getSupportExampleImageSrc: ScatterUQDataProps["getSupportExampleImageSrc"],
  getSupportExampleTabularData: ScatterUQDataProps["getSupportExampleTabularData"],
  inputDataType: InputDataType,
  label: string,
  sample: Sample,
}) => {
  const pedictiveLabels = [...sample.labels].sort((a,b) => Math.sign(b.confidence-a.confidence))
  return (
    <div>
      <RenderInput
        dataIndex={sample.inputData.dataIndex}
        getSupportExampleImageSrc={getSupportExampleImageSrc}
        getSupportExampleTabularData={getSupportExampleTabularData}
        inputDataType={inputDataType}
      />

      <div style={{padding: "0.5em"}}>
        <p>This is an example from training with a true label of <LabelAndCircle label={label}/></p>
        <p><b>Class Confidence Scores</b></p>
        <div className={styles["uq-sidebar-table-container"]}>
          <table>
            <tbody>
              {pedictiveLabels.map(({label,confidence}) => (
                <tr key={label}>
                  <td style={{textAlign:"left"}}><b>{label}:</b></td>
                  <td style={{textAlign:"right"}}>{formatConfidence(confidence)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <hr/>

        <p><b>Outlier Score:</b> {(sample.ood).toFixed(2)}</p>
      </div>
    </div>
  )
}

export const InferenceExampleMessage = ({
  getInferenceSampleImageSrc,
  getInferenceSampleTabularData,
  inputDataType,
  modelType,
  sample,
  sampleCondition,
}:{
  getInferenceSampleImageSrc: ScatterUQDataProps["getInferenceSampleImageSrc"],
  getInferenceSampleTabularData: ScatterUQDataProps["getInferenceSampleTabularData"],
  inputDataType: InputDataType,
  modelType?: string,
  sample:SampleType,
  sampleCondition: SAMPLE_CONDITIONS,
}) => {
  return (
    <div>
      <RenderInput
        dataIndex={sample.inputData.dataIndex}
        getInferenceSampleImageSrc={getInferenceSampleImageSrc}
        getInferenceSampleTabularData={getInferenceSampleTabularData}
        inputDataType={inputDataType}
      />
      
      <div style={{padding: "0.5em"}}>
        <p>This is an inference sample, marked as <b><Verdict condition={sampleCondition} modelType={modelType}/></b></p>
        <p>Its most likely class is <LabelAndCircle label={getMostLikelyClass(sample)}/></p>
        <p><b>Class Confidence Scores</b></p>
        <div className={styles["uq-sidebar-table-container"]}>
          <table>
            <tbody>
              {Object.entries(sample.classProbabilities).sort(
                ([,aValue],[,bValue]) => Math.sign(bValue-aValue)
              ).map(([label,confidence]) => (
                <tr key={label}>
                  <td style={{textAlign:"left"}}><b>{label}:</b></td>
                  <td style={{textAlign:"right"}}>{formatConfidence(confidence)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <hr/>

        <p><b>Outlier Score:</b> {(sample.ood).toFixed(2)}</p>
      </div>
    </div>
  )
}

export function PrototypeMessage({label, modelType}:{label: string, modelType?: string}) {
  const average = getClassAverageName(modelType)
  return (
    <div style={{padding: "0.5em"}}>
      <p>This is the {average} for the label <LabelAndCircle label={label}/>.</p>
      <p>There is no input associated with the {average}.</p>
    </div>
  )
}


const LabelAndCircle = ({label}:{label:string}) => (
  <b>{label} <span className={styles.circle}></span></b>
)
