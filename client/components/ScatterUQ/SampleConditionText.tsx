import { GetPrototypeSupportEmbeddingsQuery } from "@/graphql/generated"
import { SampleType } from "@/redux/inferenceSettings"
import { SAMPLE_CONDITIONS } from "@/utils/determineSampleCondition"

export function SampleConditionText({
  classConfidenceThreshold,
  condition,
  inDistributionThreshold,
  sample,
  sortedLabels,
}:{
  classConfidenceThreshold: number, //0 - 100
  condition: SAMPLE_CONDITIONS,
  inDistributionThreshold: number, //0 - 100
  sample: SampleType,
  sortedLabels: GetPrototypeSupportEmbeddingsQuery["getPrototypeSupportEmbeddings"], //from the most to the least probable
}) {
  if(sortedLabels.length === 0) return null

  const [best, second] = sortedLabels.map(({label}) => ({label, confidence: formatPercent(sample.classProbabilities[label], classConfidenceThreshold)}))
  const score = formatPercent(sample.ood, inDistributionThreshold)
  switch (condition) {
    case SAMPLE_CONDITIONS.IN_DISTRO_CONFIDENT:
      return <>
        <h4>{best.label}</h4>
        <p>The model is {best.confidence} confident that this sample is <code>{best.label}</code>, which reaches your threshold of {classConfidenceThreshold}%. Its outlier score, {score}, is within your tolerance of {inDistributionThreshold}%.</p>
      </>
    case SAMPLE_CONDITIONS.CLASS_CONFUSION:
      return <>
        <h4>{condition}</h4>
        <p>The model is not confident about the class of this sample. Its best guesses are <code>{best.label}</code> with {best.confidence} and <code>{second.label}</code> with {second.confidence}, and your threshold is {classConfidenceThreshold}%. Its outlier score, {score}, is within your tolerance of {inDistributionThreshold}%. Check the class yourself before you use it. If you train the model, more training data for these classes or clearer labels may help.</p>
      </>
    default: //SAMPLE_CONDITIONS.OOD
      return <>
        <h4>{condition}</h4>
        <p>This sample is marked as out of distribution (OOD), because its outlier score, {score}, reaches your tolerance of {inDistributionThreshold}%. The best guess of the model is <code>{best.label}</code> with {best.confidence}. Check the class yourself before you use it. If you train the model, the sample may show a class that is missing in the training data.</p>
      </>
  }
}

/**
 * Write a value from 0 to 1 as a rounded percentage. A value below the threshold is never rounded up to it.
 * @param threshold 0 - 100
 */
function formatPercent(value: number, threshold: number) {
  const percent = Math.round(value*100)
  return `${value < threshold/100 ? Math.min(percent, threshold - 1) : percent}%`
}
