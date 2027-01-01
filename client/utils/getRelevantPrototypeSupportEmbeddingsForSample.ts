import { GetPrototypeSupportEmbeddingsQuery } from "@/graphql/generated"
import { SAMPLE_CONDITIONS } from "./determineSampleCondition"

/**
 * This function returns only the relevant prototype support embeddings
 * for a sample given the sample condition
 * Ex, if the sample is confident or OOD, only show the closest class
 * If the sample is class confusion, show the two closest classes
 * @param labelsSortedByDistance      the labels sorted by closest to farthest from the sample
 * @param sampleCondition             the use case of the sample (confident, class confusion, OOD)
 * @param prototypeSupportEmbeddings  all the prototype support embeddings
 * @returns                           the prototype support embeddings relevant to the sample given the sample condition
 */
export function getRelevantPrototypeSupportEmbeddingsForSample(
  labelsSortedByDistance: GetPrototypeSupportEmbeddingsQuery["getPrototypeSupportEmbeddings"],
  sampleCondition: SAMPLE_CONDITIONS,
  prototypeSupportEmbeddings?: GetPrototypeSupportEmbeddingsQuery,
):GetPrototypeSupportEmbeddingsQuery | undefined {
  if(prototypeSupportEmbeddings) { //if we have prototype support embeddings data
    switch (sampleCondition) {
      //if this sample is indsitribution but class confusion
      case SAMPLE_CONDITIONS.CLASS_CONFUSION: {
        return {
          ...prototypeSupportEmbeddings,
          //show the two closest classes
          getPrototypeSupportEmbeddings: labelsSortedByDistance.slice(0,2),
        }
      }
      //else this sample is confident or OOD
      default: { //SAMPLE_CONDITIONS.IN_DISTRO_CONFIDENT or SAMPLE_CONDITIONS.OOD
        return {
          ...prototypeSupportEmbeddings,
          //show the closest class
          getPrototypeSupportEmbeddings: labelsSortedByDistance.slice(0,1),
        }
      }
    }
  }

  return prototypeSupportEmbeddings
}