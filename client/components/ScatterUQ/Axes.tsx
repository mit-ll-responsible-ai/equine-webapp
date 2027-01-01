// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { useEffect, useRef } from 'react'
import { axisBottom, axisLeft, ScaleLinear, select } from 'd3'

type Props = {
  scaleX: ScaleLinear<number, number>,
  scaleY: ScaleLinear<number, number>,
  svgHeight: number,
  usedHeight: number, //the size of the data within the plot
  usedWidth: number,
}

export default function Axes({scaleX, scaleY, svgHeight, usedHeight, usedWidth}: Props) {
  const xAxisRef = useRef<SVGGElement | null>(null)
  useEffect(() => {
    const xAxis = axisBottom(scaleX).ticks(Math.max(5, usedWidth/100))
    xAxisRef.current?.replaceChildren()
    select(xAxisRef.current).append("g").call(xAxis)
  }, [scaleX, usedWidth])

  const yAxisRef = useRef<SVGGElement | null>(null)
  useEffect(() => {
    const yAxis = axisLeft(scaleY).ticks(Math.min(5, usedHeight/20))
    yAxisRef.current?.replaceChildren()
    select(yAxisRef.current).append("g").call(yAxis)
  }, [scaleY, usedHeight])

  return (
    <>
      <g className="xAxis" ref={xAxisRef} transform={`translate(0,${svgHeight - 20})`}/>
      <g className="yAxis" ref={yAxisRef} transform={`translate(30,0)`}/>
    </>
  )
}
