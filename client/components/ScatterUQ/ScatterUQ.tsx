import React, { useId, useMemo, useState } from 'react'
import { extent, scaleLinear } from 'd3'

import useWidth from '@/hooks/useWidth'
import { SAMPLE_CONDITIONS } from '@/utils/determineSampleCondition'
import getMostLikelyClass from '@/utils/getMostLikelyClass'

import Axes from './Axes'
import Contours from './Contours'
import MetricsHelp from './MetricsHelp'
import getInitialFocusPoints from './getInitialFocusPoints'
import getPlotSize, { PADDING } from './getPlotSize'
import getPoints, { Point } from './getPoints'
import { ScatterUQDataProps } from './types'

import styles from "./ScatterUQ.module.scss"

type Props = ScatterUQDataProps & {
  height?: number,
  modelType?: string,
  thresholds?: number,
}

export default function ScatterUQ({
  // classConfidenceThreshold,
  continuity,
  getInferenceSampleImageSrc,
  getInferenceSampleTabularData,
  getSupportExampleImageSrc,
  getSupportExampleTabularData,
  height=400,
  inputDataType,
  modelType,
  stress,
  sampleConditions,
  samples,
  scree,
  srho,
  structuredEmbeddings,
  thresholds=10,
  trustworthiness,
  prototypeSupportEmbeddings,
}:Props) {
  const halfFilledId = useId()
  const sampleFills = { //the same fills as in Verdict.module.scss
    [SAMPLE_CONDITIONS.IN_DISTRO_CONFIDENT]: "var(--sample)",
    [SAMPLE_CONDITIONS.CLASS_CONFUSION]: `url(#${halfFilledId})`,
    [SAMPLE_CONDITIONS.OOD]: "var(--box-background)",
  }

  const [containerRef, containerWidth] = useWidth()

  //calculate the domain of the data, ie the min and max values for the data of the x and y axes
  const { domainX, domainY } = useMemo(() => {
    const coordinates = [
      ...structuredEmbeddings.labels.flatMap(l => [l.prototype, ...l.trainingExamples]),
      ...structuredEmbeddings.samples,
    ]
    return {
      domainX: extent(coordinates, d => d.x) as [number, number],
      domainY: extent(coordinates, d => d.y) as [number, number],
    }
  }, [structuredEmbeddings])

  const { isStacked, sidebarWidth, svgHeight, svgWidth, usedHeight, usedTop, usedWidth } = getPlotSize(
    containerWidth,
    height,
    (domainX[1]-domainX[0]) / (domainY[1]-domainY[0]),
  )

  /* Scales, Points */
  const scaleX = useMemo(() => {
    return scaleLinear().domain(domainX).range([PADDING.l, PADDING.l + usedWidth])
  }, [domainX, usedWidth])
  const scaleY = useMemo(() => {
    return scaleLinear().domain(domainY).range([usedTop + usedHeight, usedTop])
  }, [domainY, usedHeight, usedTop])
  
  const points = useMemo(() => getPoints({
    getInferenceSampleImageSrc, getInferenceSampleTabularData,
    getSupportExampleImageSrc, getSupportExampleTabularData,
    inputDataType, modelType, prototypeSupportEmbeddings, sampleConditions, samples,
    scaleX, scaleY, structuredEmbeddings,
  }), [
    getInferenceSampleImageSrc, getInferenceSampleTabularData,
    getSupportExampleImageSrc, getSupportExampleTabularData,
    inputDataType, modelType, prototypeSupportEmbeddings, sampleConditions, samples,
    scaleX, scaleY, structuredEmbeddings,
  ])



  /* Focus Interactions */
  const [leftFocusPoint, setLeftFocusPoint] = useState<Point | undefined>()
  const [rightFocusPoint, setRightFocusPoint] = useState<Point | undefined>()
  const getMarkProps = (point: Point) => ({
    cx: point.x,
    cy: point.y,
    onClick: () => {
      if(!samples || samples.length > 1) { //if there are multiple samples (ex dashboard global view) or no samples (ex model summary page)
        setLeftFocusPoint(point) //update the left hover point
      }
      //else there is only one sample, don't do anything
    },
    onMouseEnter: () => setRightFocusPoint(point), //only update the right focus point
  })



  /* Class Colors */
  const isOneSample = samples?.length === 1 //such a plot shows the most likely class of the sample and, if it is between classes, the runner-up
  const firstClass = isOneSample ? getMostLikelyClass(samples[0]) : leftFocusPoint?.label
  const getClassColor = (label?: string) => {
    if(label === firstClass) return "var(--likeliest-class)"
    if(isOneSample || label === rightFocusPoint?.label) return "var(--runner-up-class)"
    return "var(--other-class)"
  }



  /* The initial content for the focus points */
  const initialFocusPoints = useMemo(
    () => getInitialFocusPoints(points, prototypeSupportEmbeddings, samples),
    [points, prototypeSupportEmbeddings, samples],
  )

  //set the initial content when the data loads or changes
  const [lastInitialFocusPoints, setLastInitialFocusPoints] = useState<typeof initialFocusPoints | null>(null)
  if(initialFocusPoints !== lastInitialFocusPoints) {
    setLastInitialFocusPoints(initialFocusPoints)
    setLeftFocusPoint(initialFocusPoints.left)
    setRightFocusPoint(initialFocusPoints.right)
  }



  return (
    <div className={`${styles["uq-viz-container"]} ${isStacked ? styles.stacked : ""}`} ref={containerRef}>
      <div className={styles["uq-viz-sidebar"]} style={{width: sidebarWidth, "--panel-class": getClassColor(leftFocusPoint?.label)} as React.CSSProperties}>
        {leftFocusPoint && leftFocusPoint.msg}
      </div>

      <div className={styles["uq-viz-plot"]}>
        <div style={{position: "relative"}}>
          <svg
            aria-label={`Scatter plot of ${samples ? `${samples.length} inference sample(s) and ` : ""}the training examples and prototypes of ${prototypeSupportEmbeddings.getPrototypeSupportEmbeddings.map(l => l.label).join(", ")}`}
            role="img"
            style={{ width: svgWidth, height: svgHeight }}
            // onClick={onClickInvertSvgPixelSpace}
          >
            <defs>
              <linearGradient id={halfFilledId} x1="0" x2="0" y1="1" y2="0">
                <stop offset="50%" stopColor="var(--sample)"/>
                <stop offset="50%" stopColor="var(--box-background)"/>
              </linearGradient>
            </defs>

            <Axes scaleX={scaleX} scaleY={scaleY} svgHeight={svgHeight} usedHeight={usedHeight} usedWidth={usedWidth}/>

            <Contours
              colors={points.prototypes.map(({label}) => getClassColor(label))}
              scaleX={scaleX}
              scaleY={scaleY}
              structuredEmbeddings={structuredEmbeddings}
              svgHeight={svgHeight}
              svgWidth={svgWidth}
              thresholds={thresholds}
            />

            {points.trainingExamples.map((examples, labelIdx) => (
              <g key={labelIdx}>
                {examples.map((point, i) => (
                  <circle
                    key={i}
                    {...getMarkProps(point)}
                    className={`point ${styles["training-example-point"]}`}
                    fill={getClassColor(point.label)}
                    stroke="white"
                    strokeWidth="2"
                  />
                ))}
              </g>
            ))}

            {points.prototypes.map((point, labelIdx) => (
              <g key={labelIdx}>
                <circle
                  {...getMarkProps(point)}
                  className={`point ${styles["prototype-point"]}`}
                  fill="black"
                  stroke="white"
                  strokeWidth="2"
                />
              </g>
            ))}

            <g>
              {points.samples.map((point, i) => (
                <circle
                  key={i}
                  {...getMarkProps(point)}
                  className={`point ${styles["inference-sample-point"]}`}
                  fill={sampleFills[sampleConditions![i]]}
                  stroke="var(--sample)"
                  strokeWidth="3"
                />
              ))}
            </g>

            {points.prototypes.map(({label, x, y}, labelIdx) => {
              const isBelowSample = isOneSample && points.samples[0].y < y

              return (
                <text //the name of the class next to its prototype, on the side away from a single sample
                  key={labelIdx}
                  className={styles.className}
                  textAnchor={x < svgWidth/4 ? "start" : x > svgWidth*3/4 ? "end" : "middle"}
                  x={x}
                  y={isBelowSample ? y + 22 : Math.max(y - 12, 14)}
                >
                  {label}
                </text>
              )
            })}
          </svg>

          {rightFocusPoint && !isStacked && <div style={{
            position: "absolute",
            top: rightFocusPoint.y - 2,
            left: rightFocusPoint.x + 7,
            right: 0,
            border: "2px dashed gray",
          }}/>}

          {leftFocusPoint && !isStacked && <div style={{
            position: "absolute",
            top: leftFocusPoint.y - 2,
            left: 0,
            right: svgWidth - leftFocusPoint.x + 7,
            border: "2px dashed gray",
          }}/>}
          
          <div style={{position: "absolute", top: 0, right: "0.5rem"}}>
            <MetricsHelp continuity={continuity} scree={scree} srho={srho} stress={stress} trustworthiness={trustworthiness}/>
          </div>
        </div>

        {!isOneSample && <p className="small">Click a dot to show it in the first panel, or point at it to show it in the second. Blue dots are training examples of the class in the first panel, green dots of the class in the second, and gray dots of the other classes.</p>}
      </div>

      <div className={styles["uq-viz-sidebar"]} style={{width: sidebarWidth, "--panel-class": getClassColor(rightFocusPoint?.label)} as React.CSSProperties}>
        {rightFocusPoint && rightFocusPoint.msg}
      </div>
    </div>
  )
}
