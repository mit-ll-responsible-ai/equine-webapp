// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { useMemo } from 'react'
import { contourDensity, geoPath, ScaleLinear, scaleLinear } from 'd3'

import type { StructuredDimRedOutputType, WeightedCoordinate2DType } from './types'

type Props = {
  colors: string[], //the color of each label
  scaleX: ScaleLinear<number, number>,
  scaleY: ScaleLinear<number, number>,
  structuredEmbeddings: StructuredDimRedOutputType,
  svgHeight: number,
  svgWidth: number,
  thresholds: number,
}

const contourToPath = geoPath()

/** The shading that shows where the prototype and training examples of each label are dense */
export default function Contours({colors, scaleX, scaleY, structuredEmbeddings, svgHeight, svgWidth, thresholds}: Props) {
  const contours = useMemo(() => {
    return structuredEmbeddings.labels.map(l => ( //concat the prototype and training examples into one array
      [l.prototype].concat(l.trainingExamples)
    )).map(labelPoints => { //for each label
      //initialize a contour function for this label
      const contourFunction = contourDensity<WeightedCoordinate2DType>().size([svgWidth, svgHeight])
      .cellSize(4).thresholds(thresholds).bandwidth(40).weight(d => d.weight).x(d => d.x).y(d => d.y)
      
      return contourFunction( //calculate the contours for all the points for this label
        //transform all the UMAP points into the svg pixel space
        labelPoints.map(d => ({
          //it's important that we weight the contours by how confident the model was for each point (prototypes have weight 1)
          weight: d.weight,
          x: scaleX(d.x),
          y: scaleY(d.y),
        }))
      )
    })
  }, [scaleX, scaleY, structuredEmbeddings, thresholds, svgHeight, svgWidth])
  
  const opacityScales = contours.map(c => (
    scaleLinear().domain([0, c.length]).range([0.08, 0.5])
  ))

  return (
    <>
      {contours.map((contoursForLabel, labelIdx) => {
        const color = colors[labelIdx]
        const opacityScale = opacityScales[labelIdx]
        return contoursForLabel.map((c,i) => {
          const d = contourToPath(c) || ""
          return (
            <g key={i}>
              <path
                fill={color}
                d={d}
                opacity={0.05}
                stroke="none"
                strokeWidth={0}
              />
              <path
                fill="none"
                d={d}
                opacity={opacityScale(i)}
                stroke={color}
                strokeDasharray={color==="var(--runner-up-class)" ? "5 3" : undefined}
                strokeWidth={1}
              />
            </g>
          )
        })
      })}
    </>
  )
}
