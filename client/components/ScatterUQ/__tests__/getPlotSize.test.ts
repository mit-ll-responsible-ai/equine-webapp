// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT

import { expect, test } from 'vitest'

import getPlotSize from "../getPlotSize"

test("the sidebars go below a full width plot on a phone", () => {
  expect(getPlotSize(340, 800, 1)).toStrictEqual({
    imageSize: 0, isStacked: true, sidebarWidth: 170, svgWidth: 340, svgHeight: 330, usedWidth: 290, usedHeight: 290, usedLeft: 40, usedTop: 10,
  })
})

test.each([
  [700, 200, 300],
  [1000, 200, 600],
  [1340, 300, 740],
])("a container of %i px has sidebars of %i px beside a plot of %i px", (containerWidth, sidebarWidth, svgWidth) => {
  expect(getPlotSize(containerWidth, 800, 1)).toMatchObject({isStacked: false, sidebarWidth, svgWidth})
})

test("the plot is as high as its data needs, up to the maximum", () => {
  expect(getPlotSize(1340, 800, 2)).toMatchObject({svgHeight: 385, usedWidth: 690, usedHeight: 345})
  expect(getPlotSize(1340, 800, 0.5)).toMatchObject({svgHeight: 800, usedWidth: 380, usedHeight: 760})
})

test("flat data is in the middle of a plot of the minimum height", () => {
  expect(getPlotSize(1340, 800, 10)).toMatchObject({svgHeight: 250, usedWidth: 690, usedHeight: 69, usedTop: 80.5})
})

test("no container is too small for a plot", () => {
  expect(getPlotSize(0, 800, 1)).toMatchObject({svgWidth: 0, usedWidth: 0, usedHeight: 0})
})
