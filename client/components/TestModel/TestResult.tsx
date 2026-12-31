// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { useId, useState } from "react"
import { mean, sum } from "d3"

import InfoTooltip from "@/components/InfoTooltip/InfoTooltip"
import { formatPercent } from "@/components/ScatterUQ/SampleConditionText"
import { INPUTS, countInputs } from "@/components/Training/LabeledDataFormat"
import Verdict from "@/components/Verdict/Verdict"
import VerdictHelp from "@/components/Verdict/VerdictHelp"
import type { InputType, TestModelMutation } from "@/graphql/generated"
import type { InputDataType } from "@/redux/inferenceSettings"
import determineSampleCondition, { SAMPLE_CONDITIONS } from "@/utils/determineSampleCondition"
import getThresholds from "@/utils/localStorage/getThresholds"

import ClassMatrix from "./ClassMatrix"
import MixUps from "./MixUps"
import getConfidenceText from "./getConfidenceText"

import styles from "./TestModel.module.scss"

type Props = {
  filenames: string[],
  inputDataType: InputDataType,
  inputType: InputType,
  modelType: string,
  result: TestModelMutation["testModel"],
}

/** How often a model is right about labeled files, how that goes with its verdicts, and what it mixes up */
export default function TestResult({filenames, inputDataType, inputType, modelType, result}: Props) {
  const id = useId()
  const [{classConfidenceThreshold, inDistributionThreshold}] = useState(getThresholds)
  const {confusionMatrix, numTestExamples, samples} = result

  const inputs = INPUTS[inputType].name
  const numRight = sum(confusionMatrix, (row, i) => row[i])
  const share = numRight/samples.length
  const tested = numTestExamples.map(({numExamples}, i) => ({numExamples, numRight: confusionMatrix[i][i]})).filter(({numExamples}) => numExamples > 0)
  const testedSamples = samples.map(sample => ({
    ...sample,
    condition: determineSampleCondition({classProbabilities: {[sample.predictedLabel]: sample.confidence}, coordinates: [], inputData: sample.inputData, ood: sample.ood}, classConfidenceThreshold, inDistributionThreshold),
  }))

  return (
    <div className={styles.testResult}>
      <p>{countInputs(samples.length, inputType)} of {tested.length < numTestExamples.length && `${tested.length} of the `}{numTestExamples.length} classes{tested.length < numTestExamples.length && " of the model"}, from the file{filenames.length > 1 && "s"} {filenames.join(", ")}.</p>
      <p><b className={styles.share}>{numRight} of {samples.length} right</b> ({formatPercent(share, 100)})</p>

      <h3 id={id}>Can you trust what it tells you? <InfoTooltip placement="top" tooltipContent={<VerdictHelp modelType={modelType}/>}/></h3>
      <table aria-labelledby={id} className={styles.verdicts} role="table">
        <tbody role="rowgroup">
          {Object.values(SAMPLE_CONDITIONS).map(condition => {
            const ofVerdict = testedSamples.filter(sample => sample.condition === condition)
            const right = ofVerdict.filter(({predictedLabel, trueLabel}) => predictedLabel === trueLabel).length
            return (
              <tr key={condition} role="row">
                <th role="rowheader" scope="row"><Verdict condition={condition} modelType={modelType}/></th>
                <td role="cell">{ofVerdict.length ? `${right} of ${ofVerdict.length} right` : "none"}</td>
                <td aria-hidden>{ofVerdict.length > 0 && <div className={styles.bar}><div style={{width: `${100*right/ofVerdict.length}%`}}/></div>}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p>{getConfidenceText(mean(samples, ({confidence}) => confidence)!, share, samples.length, countInputs(samples.length, inputType))}</p>
      <p className="small">The verdicts use the limits of your dashboard: a class confidence threshold of {classConfidenceThreshold}% and an outlier tolerance of {inDistributionThreshold}%.</p>

      <h3>What does it mix up?</h3>
      <MixUps {...{classConfidenceThreshold, inputDataType, inputType, modelType, result}} samples={testedSamples}/>

      <ClassMatrix confusionMatrix={confusionMatrix} inputs={inputs} labels={numTestExamples.map(({label}) => label)}/>

      <details>
        <summary>Scores for experts</summary>
        <dl>
          {new Set(tested.map(({numExamples}) => numExamples)).size > 1 && <>
            <dt>Balanced accuracy: {formatPercent(mean(tested, ({numExamples, numRight}) => numRight/numExamples)!, 100)}</dt>
            <dd>The share of right answers in each class of the files, averaged, so that a small class counts as much as a large one: 100% is best.</dd>
          </>}
          <dt>Brier score: {result.brierScore.toFixed(3)}</dt>
          <dd>How far the confidences in all the classes are from the truth: 0 is best and 2 is worst.</dd>
          <dt>Brier skill score: {result.brierSkillScore.toFixed(3)}</dt>
          <dd>How much better the Brier score is than that of a guess that finds all the classes equally likely: 1 is best, 0 is no better than this guess, and below 0 is worse.</dd>
          <dt>Expected calibration error: {result.expectedCalibrationError.toFixed(3)}</dt>
          <dd>How far the confidence is from the share of right answers, on average over groups of {inputs} with a similar confidence: 0 is best and 1 is worst.</dd>
        </dl>
      </details>
    </div>
  )
}
