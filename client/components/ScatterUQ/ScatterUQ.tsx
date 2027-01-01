import React, { useId, useMemo, useState } from 'react'
import { extent, scaleLinear } from 'd3'

import useWidth from '@/hooks/useWidth'
import { SAMPLE_CONDITIONS } from '@/utils/determineSampleCondition'
import getClassAverageName from '@/utils/getClassAverageName'
import getMostLikelyClass from '@/utils/getMostLikelyClass'

import Axes from './Axes'
import Contours from './Contours'
import Measurements from './Measurements'
import MetricsHelp from './MetricsHelp'
import PointList from './PointList'
import chooseImages from './chooseImages'
import getInitialFocusPoints from './getInitialFocusPoints'
import getPlotSize from './getPlotSize'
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

  const isOneSample = samples?.length === 1 //such a plot shows the most likely class of the sample and, if its verdict is about several classes, the runner-up

  const [containerRef, containerWidth] = useWidth()

  //calculate the domain of the data, ie the min and max values for the data of the x and y axes
  const { domainX, domainY } = useMemo(() => {
    const coordinates = [
      ...structuredEmbeddings.labels.flatMap(l => [l.prototype, ...l.trainingExamples]),
      ...structuredEmbeddings.samples,
    ]
    const domainX = extent(coordinates, d => d.x) as [number, number]
    const domainY = extent(coordinates, d => d.y) as [number, number]

    if(domainX[0] === domainX[1]) {
      const padding = (domainY[1] - domainY[0] || 1) / 2
      domainX[0] -= padding
      domainX[1] += padding
    }
    if(domainY[0] === domainY[1]) {
      const padding = (domainX[1] - domainX[0] || 1) / 2
      domainY[0] -= padding
      domainY[1] += padding
    }

    return { domainX, domainY }
  }, [structuredEmbeddings])

  const { imageSize, isStacked, sidebarWidth, svgHeight, svgWidth, usedHeight, usedLeft, usedTop, usedWidth } = getPlotSize(
    containerWidth,
    height,
    (domainX[1]-domainX[0]) / (domainY[1]-domainY[0]),
    isOneSample && (inputDataType === "Image" || inputDataType === "Video"),
  )

  /* Scales, Points */
  const scaleX = useMemo(() => {
    return scaleLinear().domain(domainX).range([usedLeft, usedLeft + usedWidth])
  }, [domainX, usedLeft, usedWidth])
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
  const { allPoints, images, names, prototypes } = useMemo(() => {
    //a plot of one sample shows the only training example of a class instead of a prototype at the same place
    const isReplaced = (labelIdx: number) => {
      const [example, ...others] = points.trainingExamples[labelIdx], { x, y } = points.prototypes[labelIdx]
      return isOneSample && example && others.length === 0 && Math.hypot(example.x - x, example.y - y) < 1
    }
    const names = points.prototypes.map((point, i) => getNamePlace(point, isReplaced(i) ? imageSize/2 : 0, points.samples, svgWidth))
    const prototypes = points.prototypes.filter((_, i) => !isReplaced(i))
    const examples = points.trainingExamples.flat()
    const sizes = new Map(imageSize === 0 ? [] : [...points.samples.map(p => [p, imageSize + 8] as const), ...examples.map(p => [p, imageSize] as const)])
    return {
      allPoints: [...points.samples, ...examples, ...prototypes],
      images: chooseImages(sizes, prototypes, names),
      names,
      prototypes,
    }
  }, [imageSize, isOneSample, points, svgWidth])



  /* Focus Interactions */
  const [leftFocusPoint, setLeftFocusPoint] = useState<Point | undefined>()
  const [rightFocusPoint, setRightFocusPoint] = useState<Point | undefined>()
  const showLeft = (point: Point) => {
    if(!isOneSample) { //if there are multiple samples (ex dashboard global view) or no samples (ex model summary page)
      setLeftFocusPoint(point) //update the left hover point
    }
    //else there is only one sample, don't do anything
  }
  const getMarkProps = (point: Point) => ({
    cx: point.x,
    cy: point.y,
    onClick: () => showLeft(point),
    onMouseEnter: () => setRightFocusPoint(point), //only update the right focus point
  })



  /* Class Colors */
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
    <>
      <div className={`${styles["uq-viz-container"]} ${isStacked ? styles.stacked : ""}`} ref={containerRef}>
        <div className={styles["uq-viz-sidebar"]} style={{width: sidebarWidth, "--panel-class": getClassColor(leftFocusPoint?.label)} as React.CSSProperties}>
          {leftFocusPoint && leftFocusPoint.msg}
        </div>

        <div className={styles["uq-viz-plot"]}>
          <div style={{position: "relative"}}>
            <svg
              aria-label={`Scatter plot of ${samples ? `${samples.length} inference sample(s) and ` : ""}the training examples and ${getClassAverageName(modelType)}s of ${prototypeSupportEmbeddings.getPrototypeSupportEmbeddings.map(l => l.label).join(", ")}`}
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

              {!isStacked && leftFocusPoint && <line className={styles.panelLine} x1={0} x2={leftFocusPoint.x} y1={leftFocusPoint.y} y2={leftFocusPoint.y}/>}
              {!isStacked && rightFocusPoint && <line className={styles.panelLine} x1={rightFocusPoint.x} x2={svgWidth} y1={rightFocusPoint.y} y2={rightFocusPoint.y}/>}

              {points.trainingExamples.map((examples, labelIdx) => (
                <g key={labelIdx}>
                  {examples.map((point, i) => images.has(point) ? (
                    <PointImage key={i} {...getMarkProps(point)} color={getClassColor(point.label)} size={images.get(point)!} src={point.imageSrc}/>
                  ) : (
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

              {prototypes.map((point, labelIdx) => (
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
                {points.samples.map((point, i) => images.has(point) ? (
                  <PointImage key={i} {...getMarkProps(point)} color="var(--sample)" fill={sampleFills[sampleConditions![i]]} size={images.get(point)!} src={point.imageSrc}/>
                ) : (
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

              {rightFocusPoint && <Ring imageSize={images.get(rightFocusPoint)} point={rightFocusPoint}/>}

              {points.prototypes.map(({label}, i) => (
                <text key={i} className={styles.className} textAnchor={names[i].textAnchor} x={points.prototypes[i].x} y={names[i].baseline}>{label}</text>
              ))}
            </svg>

            <PointList onChoose={setRightFocusPoint} onEnter={showLeft} point={rightFocusPoint} points={allPoints}/>

            <div style={{position: "absolute", top: "-1.25rem", right: 0}}>
              <MetricsHelp continuity={continuity} scree={scree} srho={srho} stress={stress} trustworthiness={trustworthiness}/>
            </div>
          </div>

          {!isOneSample && <p className="small">Click a dot to show it in the first panel, or point at it to show it in the second. With the keyboard, use the arrow keys and Enter. A ring marks the dot of the second panel. Blue dots are training examples of the class in the first panel, green dots of the class in the second, and gray dots of the other classes.</p>}
        </div>

        <div className={styles["uq-viz-sidebar"]} style={{width: sidebarWidth, "--panel-class": getClassColor(rightFocusPoint?.label)} as React.CSSProperties}>
          {rightFocusPoint && rightFocusPoint.msg}
        </div>
      </div>

      {isOneSample && inputDataType === "Tabular" && (
        <Measurements
          getInferenceSampleTabularData={getInferenceSampleTabularData}
          getSupportExampleTabularData={getSupportExampleTabularData}
          prototypeSupportEmbeddings={prototypeSupportEmbeddings}
          sample={samples[0]}
        />
      )}
    </>
  )
}


/** @returns where the name of a class is, at a distance above or below its prototype. It is below if there is no room above or a single sample is there */
function getNamePlace({label, x, y}: Point, distance: number, samples: Point[], svgWidth: number) {
  const textAnchor = x < svgWidth/4 ? "start" : x > svgWidth*3/4 ? "end" : "middle"
  const isBelow = samples.length === 1 && samples[0].y < y || y - distance < 26
  const baseline = isBelow ? y + distance + 22 : y - distance - 12
  const width = 8*label.length //about the width of bold letters
  return {baseline, height: 16, textAnchor, width, x: x + {start: width/2, middle: 0, end: -width/2}[textAnchor], y: baseline - 6} as const
}

/** A line around the image or the dot of a point */
const Ring = ({imageSize, point}: {imageSize?: number, point: Point}) => {
  const radius = imageSize ? imageSize/2 + 3 : 12
  return <rect className={styles.ring} height={2*radius} rx={imageSize ? 0 : radius} width={2*radius} x={point.x - radius} y={point.y - radius}/>
}

/** The image of a point, in a frame with the color of its dot. The frame is wider if it has a fill, which it shows between a line and the image */
const PointImage = ({color, cx, cy, fill, size, src, ...events}: {color: string, cx: number, cy: number, fill?: string, onClick: () => void, onMouseEnter: () => void, size: number, src?: string}) => {
  const [line, frame] = fill ? [2, 6] : [3, 3] //pixels
  return (
    <g className="point" {...events}>
      <rect fill={fill || "var(--box-background)"} height={size - line} stroke={color} strokeWidth={line} width={size - line} x={cx - (size - line)/2} y={cy - (size - line)/2}/>
      <image height={size - 2*frame} href={src} width={size - 2*frame} x={cx - size/2 + frame} y={cy - size/2 + frame}/>
    </g>
  )
}
