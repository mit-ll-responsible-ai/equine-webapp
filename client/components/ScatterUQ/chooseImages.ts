// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import type { Coordinate2DType } from './types'

export type Box = Coordinate2DType & { height: number, width: number } //x and y are its center

export const DOT_SIZE = 16 //pixels

const makeBox = ({x, y}: Coordinate2DType, size: number) => ({height: size, width: size, x, y})
const isApart = (a: Box, b: Box) => Math.abs(a.x - b.x) >= (a.width + b.width)/2 || Math.abs(a.y - b.y) >= (a.height + b.height)/2

/**
 * Choose the points of a plot whose images hide nothing when they take the place of their dots
 * @param points  the points that have an image. The first ones are chosen before the ones that are close to them
 * @param dots    the points without an image
 * @param names   where the plot has text
 * @param size    the pixels of an image
 */
export default function chooseImages<T extends Coordinate2DType>(points: T[], dots: Coordinate2DType[], names: Box[], size: number) {
  const chosen = new Set<T>()
  points.forEach(point => {
    const marks = [...points, ...dots].filter(other => other !== point).map(other => makeBox(other, chosen.has(other as T) ? size : DOT_SIZE))
    if([...marks, ...names].every(other => isApart(makeBox(point, size), other))) chosen.add(point)
  })
  return chosen
}
