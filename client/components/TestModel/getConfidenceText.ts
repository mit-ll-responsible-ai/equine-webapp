// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT

const MIN_COUNT = 30 //with fewer answers, two standard errors are too small a margin

/**
 * Compare how confident a model is with how often it is right. The difference counts if it is more than two standard errors:
 * a model that is as confident as it is right has a larger one in at most about 1 of 15 tests.
 * @param confidence  mean confidence in the predicted classes, from 0 to 1
 * @param share       share of the answers that are right, from 0 to 1
 * @param count       number of answers
 * @param inputs      the answers' inputs with their number, such as "600 pictures"
 */
export default function getConfidenceText(confidence: number, share: number, count: number, inputs: string) {
  const margin = 2*Math.sqrt(Math.max(confidence*(1 - confidence), share*(1 - share))/count)
  const [confidencePercent, sharePercent, points] = [confidence, share, margin].map(value => Number((100*value).toFixed(1)))

  if(count < MIN_COUNT) {
    return `On average the model was ${confidencePercent}% confident and ${sharePercent}% right, but ${inputs} are too few to tell whether its confidence can be trusted. Test it with at least ${MIN_COUNT}.`
  }
  if(Math.abs(confidence - share) <= margin) {
    return `The model is about as confident as it is right, as far as ${inputs} can tell: on average it was ${confidencePercent}% confident and ${sharePercent}% right, and up to ${points} points of difference can be chance.`
  }
  return `The model is ${confidence > share ? "overconfident" : "less confident than it is right"}: on average it was ${confidencePercent}% confident, but ${sharePercent}% right.`
}
