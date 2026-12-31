// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import type { Coordinate2DType } from './types'

export type Box = Coordinate2DType & { height: number, width: number } //x and y are its center

export const DOT_SIZE = 16 //pixels

const makeBox = ({x, y}: Coordinate2DType, size: number) => ({height: size, width: size, x, y})
const isApart = (a: Box, b: Box) => Math.abs(a.x - b.x) >= (a.width + b.width)/2 || Math.abs(a.y - b.y) >= (a.height + b.height)/2

/**
 * Choose the points of a plot whose images hide nothing when they take the place of their dots
 * @param sizes  the points that have an image, with the pixels of the image. The first ones are chosen before the ones that are close to them
 * @param dots   the points without an image
 * @param names  where the plot has text
 * @returns      the chosen points with the pixels of their images
 */
export default function chooseImages<T extends Coordinate2DType>(sizes: Map<T, number>, dots: Coordinate2DType[], names: Box[]) {
  const chosen = new Map<T, number>()
  sizes.forEach((size, point) => {
    const marks = [...Array.from(sizes.keys()), ...dots].filter(other => other !== point).map(other => makeBox(other, chosen.get(other as T) || DOT_SIZE))
    if([...marks, ...names].every(other => isApart(makeBox(point, size), other))) chosen.set(point, size)
  })
  return chosen
}
