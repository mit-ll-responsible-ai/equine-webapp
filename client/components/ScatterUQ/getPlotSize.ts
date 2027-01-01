// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT

const PADDING = {t:10,l:40,b:30,r:10}
const MIN_HEIGHT = 250

/**
 * Get the pixel sizes of a scatter plot, which keeps the aspect ratio of its data, and of its two sidebars
 * @param containerWidth  width of the plot and its sidebars together
 * @param maxHeight       largest height of the plot
 * @param aspectRatio     width / height of the data
 * @param hasImages       whether the plot needs room for images at its edges
 * @returns               isStacked is true if the sidebars go below the plot instead of beside it,
 *                        imageSize is the width and height of an image, 0 without images,
 *                        usedWidth and usedHeight are the size of the data within the plot,
 *                        and usedLeft and usedTop are the distances from the left and top of the plot to its data
 */
export default function getPlotSize(containerWidth: number, maxHeight: number, aspectRatio: number, hasImages=false) {
  const isStacked = containerWidth < 700
  const sidebarWidth = isStacked ? containerWidth/2 : containerWidth > 1000 ? 300 : 200
  const svgWidth = isStacked ? containerWidth : containerWidth - 2*sidebarWidth
  const imageSize = !hasImages ? 0 : svgWidth < 500 ? 28 : 40

  const availableWidth = Math.max(0, svgWidth - PADDING.l - PADDING.r - imageSize) //width minus padding
  const availableHeight = maxHeight - PADDING.t - PADDING.b - imageSize //height minus padding
  const usedWidth = Math.min(availableWidth, availableHeight*aspectRatio)
  const usedHeight = Math.min(availableHeight, availableWidth/aspectRatio)
  const svgHeight = Math.max(MIN_HEIGHT, usedHeight + PADDING.t + PADDING.b + imageSize)

  return {
    imageSize,
    isStacked,
    sidebarWidth,
    svgHeight,
    svgWidth,
    usedHeight,
    usedLeft: PADDING.l + imageSize/2,
    usedTop: PADDING.t + (svgHeight - PADDING.t - PADDING.b - usedHeight)/2, //center the data vertically
    usedWidth,
  }
}
