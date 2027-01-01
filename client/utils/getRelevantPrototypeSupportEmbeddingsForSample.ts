import { GetPrototypeSupportEmbeddingsQuery } from "@/graphql/generated"
import { SampleType } from "@/redux/inferenceSettings"
import { SAMPLE_CONDITIONS } from "./determineSampleCondition"
import getLabelsSortedByProbability from "./getLabelsSortedByProbability"

/**
 * This function returns only the relevant prototype support embeddings
 * for a sample given the sample condition
 * Ex, if the sample is confident or OOD, only show the most likely class
 * If the sample is class confusion, show the two most likely classes
 * @param sample                      the sample we want to visualize
 * @param sampleCondition             the use case of the sample (confident, class confusion, OOD)
 * @param prototypeSupportEmbeddings  all the prototype support embeddings
 * @returns                           the prototype support embeddings relevant to the sample given the sample condition
 */
export function getRelevantPrototypeSupportEmbeddingsForSample(
  sample: SampleType,
  sampleCondition: SAMPLE_CONDITIONS,
  prototypeSupportEmbeddings: GetPrototypeSupportEmbeddingsQuery,
):GetPrototypeSupportEmbeddingsQuery {
  const numClasses = sampleCondition === SAMPLE_CONDITIONS.CLASS_CONFUSION ? 2 : 1
  return {
    ...prototypeSupportEmbeddings,
    getPrototypeSupportEmbeddings: getLabelsSortedByProbability(sample, prototypeSupportEmbeddings).slice(0, numClasses),
  }
}
