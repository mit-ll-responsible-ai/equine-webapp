import { GetPrototypeSupportEmbeddingsQuery } from "@/graphql/generated"
import { SampleType } from "@/redux/inferenceSettings"
import { SAMPLE_CONDITIONS } from "./determineSampleCondition"
import getLabelsSortedByProbability from "./getLabelsSortedByProbability"

/**
 * This function returns only the relevant prototype support embeddings
 * for a sample given the sample condition
 * Ex, if the sample is confident, only show the most likely class
 * If its verdict is about several classes, show the two most likely classes
 * @param sample                      the sample we want to visualize
 * @param sampleCondition             the use case of the sample (confident, class confusion, OOD)
 * @param prototypeSupportEmbeddings  all the prototype support embeddings
 * @param modelType                   the type of the model from its summary, undefined if it is not known
 * @returns                           the prototype support embeddings relevant to the sample given the sample condition
 */
export function getRelevantPrototypeSupportEmbeddingsForSample(
  sample: SampleType,
  sampleCondition: SAMPLE_CONDITIONS,
  prototypeSupportEmbeddings: GetPrototypeSupportEmbeddingsQuery,
  modelType?: string,
):GetPrototypeSupportEmbeddingsQuery {
  const numClasses = isAboutSeveralClasses(sampleCondition, modelType) ? 2 : 1
  return {
    ...prototypeSupportEmbeddings,
    getPrototypeSupportEmbeddings: getLabelsSortedByProbability(sample, prototypeSupportEmbeddings).slice(0, numClasses),
  }
}

/** @returns whether a verdict says that several classes are likely. The outlier score of an EquineGP is high only then */
export function isAboutSeveralClasses(condition: SAMPLE_CONDITIONS, modelType?: string) {
  return condition === SAMPLE_CONDITIONS.CLASS_CONFUSION || (condition === SAMPLE_CONDITIONS.OOD && modelType === "EquineGP")
}
