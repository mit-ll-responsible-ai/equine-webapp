// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import type { GetPrototypeSupportEmbeddingsQuery } from '@/graphql/generated'
import type { SampleType } from '@/redux/inferenceSettings'

import getPoints, { Point } from './getPoints'

/** @returns the points that the two panels show until the user picks others */
export default function getInitialFocusPoints(
  points: ReturnType<typeof getPoints>,
  prototypeSupportEmbeddings: GetPrototypeSupportEmbeddingsQuery,
  samples?: SampleType[],
): {left?: Point, right?: Point} {
  if(!samples) { //ex model summary page
    //ASSUME there are at least two classes that each have at least one training example
    return {left: points.trainingExamples[0][0], right: points.trainingExamples[1][0]}
  }
  if(samples.length > 1) { //ex dashboard global plot
    return {left: points.samples[0], right: points.samples[1]}
  }

  //there is only one sample (ex local sample plot), set the right focus point to the closest training example in the high dimensional space
  let closestDistance = Infinity
  let closestPoint: Point | undefined
  prototypeSupportEmbeddings.getPrototypeSupportEmbeddings.forEach((label, labelIdx) => {
    label.trainingExamples.forEach(({coordinates}, i) => {
      const distance = Math.hypot(...coordinates.map((c, dim) => c - samples[0].coordinates[dim]))
      if(distance < closestDistance) {
        closestDistance = distance
        closestPoint = points.trainingExamples[labelIdx][i]
      }
    })
  })
  return {left: points.samples[0], right: closestPoint}
}
