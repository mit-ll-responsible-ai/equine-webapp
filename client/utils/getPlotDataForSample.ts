import { SampleType } from "@/redux/inferenceSettings"
import getLabelsSortedByProbability from "./getLabelsSortedByProbability"
import { SAMPLE_CONDITIONS } from "./determineSampleCondition"
import { getRelevantPrototypeSupportEmbeddingsForSample } from "./getRelevantPrototypeSupportEmbeddingsForSample"
import { GetPrototypeSupportEmbeddingsQuery } from "@/graphql/generated";


export type PlotDataForSample = {
  getPrototypeSupportEmbeddings?: GetPrototypeSupportEmbeddingsQuery,
  labelsSortedByProbability: GetPrototypeSupportEmbeddingsQuery["getPrototypeSupportEmbeddings"],
  sample: SampleType,
  sampleCondition: SAMPLE_CONDITIONS,
}

/**
 * @param sample                      the sample we want to visualize
 * @param sampleCondition             the use case of the sample (confident, class confusion, OOD)
 * @param prototypeSupportEmbeddings  all the prototype support embeddings
 * @returns                           all the plot data needed for one sample
 */
export function getPlotDataForSample(
  sample: SampleType,
  sampleCondition: SAMPLE_CONDITIONS,
  prototypeSupportEmbeddings?: GetPrototypeSupportEmbeddingsQuery,
):PlotDataForSample {
  const labelsSortedByProbability = getLabelsSortedByProbability(sample, prototypeSupportEmbeddings)

  return {
    getPrototypeSupportEmbeddings: getRelevantPrototypeSupportEmbeddingsForSample(
      labelsSortedByProbability,
      sampleCondition,
      prototypeSupportEmbeddings
    ),
    labelsSortedByProbability,
    sample,
    sampleCondition,
  }
}
