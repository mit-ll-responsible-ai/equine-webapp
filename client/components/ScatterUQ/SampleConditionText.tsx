import { SampleType } from "@/redux/inferenceSettings"
import Verdict from "@/components/Verdict/Verdict"
import { SAMPLE_CONDITIONS } from "@/utils/determineSampleCondition"
import getMostLikelyClass from "@/utils/getMostLikelyClass"
import getOutlierMeaning from "@/utils/getOutlierMeaning"
import { isAboutSeveralClasses } from "@/utils/getRelevantPrototypeSupportEmbeddingsForSample"
import getRunnerUp from "@/utils/getRunnerUp"

export function SampleConditionText({
  classConfidenceThreshold,
  condition,
  inDistributionThreshold,
  modelType,
  sample,
}:{
  classConfidenceThreshold: number, //0 - 100
  condition: SAMPLE_CONDITIONS,
  inDistributionThreshold: number, //0 - 100
  modelType?: string,
  sample: SampleType,
}) {
  const [best, second] = [getMostLikelyClass(sample), getRunnerUp(sample)!].map(label => ({label, confidence: formatPercent(sample.classProbabilities[label], classConfidenceThreshold)}))
  const score = formatPercent(sample.ood, inDistributionThreshold)
  const heading = <h2><Verdict condition={condition} modelType={modelType}/>: {getPossibleClasses(sample, condition)}</h2>
  switch (condition) {
    case SAMPLE_CONDITIONS.IN_DISTRO_CONFIDENT:
      return <>
        {heading}
        <p>The model is {best.confidence} confident that this sample is <b>{best.label}</b>, which reaches your threshold of {classConfidenceThreshold}%. Its outlier score, {score}, is within your tolerance of {inDistributionThreshold}%.</p>
      </>
    case SAMPLE_CONDITIONS.CLASS_CONFUSION:
      return <>
        {heading}
        <p>The model is not confident about the class of this sample. Its best guesses are <b>{best.label}</b> with {best.confidence} and <b>{second.label}</b> with {second.confidence}, and your threshold is {classConfidenceThreshold}%. Its outlier score, {score}, is within your tolerance of {inDistributionThreshold}%. Check the class yourself before you use it. If you train the model, more training data for these classes or clearer labels may help.</p>
      </>
    default: //SAMPLE_CONDITIONS.OOD
      return <>
        {heading}
        <p>This sample is marked, because its outlier score, {score}, reaches your tolerance of {inDistributionThreshold}%. {getOutlierMeaning(modelType)} {isAboutSeveralClasses(condition, modelType) ? <>The best guesses of the model are <b>{best.label}</b> with {best.confidence} and <b>{second.label}</b> with {second.confidence}.</> : <>The best guess of the model is <b>{best.label}</b> with {best.confidence}.</>} Check the class yourself before you use it.{modelType==="EquineProtonet" && " If you train the model, the sample may show a class that is missing in the training data."}</p>
      </>
  }
}

/** @returns the classes that the sample can have, as the verdict on it leaves them open */
export function getPossibleClasses(sample: SampleType, condition: SAMPLE_CONDITIONS) {
  const best = getMostLikelyClass(sample)
  if(condition === SAMPLE_CONDITIONS.CLASS_CONFUSION) return `${best} or ${getRunnerUp(sample)}`
  return condition === SAMPLE_CONDITIONS.OOD ? `${best}?` : best
}

/**
 * Write a value from 0 to 1 as a rounded percentage. A value below the threshold is never rounded up to it.
 * @param threshold 0 - 100
 */
export function formatPercent(value: number, threshold: number) {
  const percent = Math.round(value*100)
  return `${value < threshold/100 ? Math.min(percent, threshold - 1) : percent}%`
}
