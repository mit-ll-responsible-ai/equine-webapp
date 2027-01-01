// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import React, { useId, useMemo, useRef, useState } from "react"
import Link from "next/link"
import Button from "react-bootstrap/Button"
import { minIndex, rollup, scaleSqrt, sum } from "d3"

import { formatPercent } from "@/components/ScatterUQ/SampleConditionText"
import Verdict from "@/components/Verdict/Verdict"
import useWidth from "@/hooks/useWidth"
import type { SampleType } from "@/redux/inferenceSettings"
import determineSampleCondition, { SAMPLE_CONDITIONS } from "@/utils/determineSampleCondition"
import getMostLikelyClass from "@/utils/getMostLikelyClass"
import { getOutlierAxisName } from "@/utils/getOutlierScoreText"
import getSampleNumber from "@/utils/getSampleNumber"
import getVerdictName from "@/utils/getVerdictName"

import getMarks, { Mark } from "./getMarks"

import styles from "./DecisionMap.module.scss"
import verdictStyles from "@/components/Verdict/Verdict.module.scss"

type Props = {
  changeClassConfidenceThreshold: (n: number) => void,
  changeInDistributionThreshold: (n: number) => void,
  chosen: Set<SampleType>, //the samples chosen on the map, empty if all samples are shown
  classConfidenceThreshold: number,
  disabled?: boolean, //whether the limits are fixed
  filters: string[],
  getUrl: (sample: SampleType) => string, //the address of a sample
  inDistributionThreshold: number,
  modelType?: string,
  samples: SampleType[],
  setChosen: (samples: Set<SampleType>) => void,
}

type Point = {x: number, y: number}

//pixels: the size of the map, its axes, and the space between an axis and the value 0%
const HEIGHT = 420
const AXIS = {x: 62, y: HEIGHT - 34}
const PADDING = 16

/** A scale for percentages, which gives more room to the ones near 100% */
const makeScale = (start: number, end: number) => {
  const scale = scaleSqrt([100, 0], [start, end]).clamp(true)
  return {getPercent: (position: number) => 100 - scale.invert(position), getPosition: (percent: number) => scale(100 - percent)}
}
const scaleY = makeScale(AXIS.y - PADDING, PADDING)

const TICKS = [0, 100, 50, 80, 95, 90, 99]
/** @returns the limit and the ticks that are at least this many pixels away from it and from the ticks before them */
const getTicks = (limit: number, getPosition: (percent: number) => number, distance: number) => TICKS.reduce(
  (ticks, tick) => ticks.some(t => Math.abs(getPosition(t) - getPosition(tick)) < distance) ? ticks : [...ticks, tick],
  [limit]
)

const getRadius = (mark: Mark) => Math.min(15, 6*mark.samples.length**0.25)

/** @returns where the pointer is in the element */
function getPoint({clientX, clientY}: React.PointerEvent, element: HTMLElement): Point {
  const { left, top } = element.getBoundingClientRect()
  return {x: clientX - left, y: clientY - top}
}

/** @returns the index of the closest mark that the point touches, or -1 */
const findMark = (marks: Mark[], {x, y}: Point, reach: number) => minIndex(marks, mark => {
  const distance = Math.hypot(mark.x - x, mark.y - y)
  return distance <= Math.max(reach, getRadius(mark)) ? distance : undefined
})

/** All samples by class confidence and outlier score, with the two limits that decide on their verdicts */
export default function DecisionMap({
  changeClassConfidenceThreshold,
  changeInDistributionThreshold,
  chosen,
  classConfidenceThreshold,
  disabled,
  filters,
  getUrl,
  inDistributionThreshold,
  modelType,
  samples,
  setChosen,
}: Props) {
  const id = useId()
  const marksRef = useRef<HTMLDivElement | null>(null)
  const [mapRef, width] = useWidth()
  const scaleX = useMemo(() => makeScale(AXIS.x + PADDING, width - PADDING), [width])

  const marks = useMemo(() => getMarks(
    samples,
    sample => determineSampleCondition(sample, classConfidenceThreshold, inDistributionThreshold),
    filters,
    chosen,
    sample => [scaleX.getPosition(100*sample.ood), scaleY.getPosition(100*sample.classProbabilities[getMostLikelyClass(sample)])],
  ), [chosen, classConfidenceThreshold, filters, inDistributionThreshold, samples, scaleX])
  const options = marks.filter(mark => mark.matchesFilters)

  const [chosenSample] = chosen.size === 1 ? Array.from(chosen) : []
  const [activeIndex, setActiveIndex] = useState<number>(-1) //the option that is pointed at, or reached with the arrow keys
  const active: Mark | undefined = options[activeIndex]
  const [area, setArea] = useState<{from: Point, to: Point} | null>(null) //the area that the pointer draws

  const toggle = (mark?: Mark) => {
    if(!mark) return
    const newChosen = new Set(chosen)
    mark.samples.forEach(sample => mark.isChosen ? newChosen.delete(sample) : newChosen.add(sample))
    setChosen(newChosen)
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    const newIndex = {
      ArrowDown: activeIndex + 1, ArrowRight: activeIndex + 1, ArrowLeft: activeIndex - 1, ArrowUp: activeIndex - 1, End: options.length, Home: 0,
    }[e.key]
    if(newIndex !== undefined) setActiveIndex(Math.max(0, Math.min(options.length - 1, newIndex)))
    else if(e.key === "Enter" || e.key === " ") toggle(active)
    else if(e.key === "Escape") setChosen(new Set())
    else return
    e.preventDefault()
  }

  const findOption = (e: React.PointerEvent<HTMLElement>) => findMark(options, getPoint(e, e.currentTarget), e.pointerType === "touch" ? 20 : 12)
  const onPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if(e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    setArea({from: getPoint(e, e.currentTarget), to: getPoint(e, e.currentTarget)})
  }
  const onPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if(area) setArea({...area, to: getPoint(e, e.currentTarget)})
    setActiveIndex(area ? -1 : findOption(e))
  }
  const onPointerUp = (e: React.PointerEvent<HTMLElement>) => {
    if(!area) return
    setArea(null)
    const { height, left, top, width } = getBox(area.from, getPoint(e, e.currentTarget))
    if(width + height < 8) return toggle(options[findOption(e)])
    const inArea = options.filter(({x, y}) => x >= left && x <= left + width && y >= top && y <= top + height)
    if(inArea.length > 0) setChosen(new Set(inArea.flatMap(mark => mark.samples)))
  }

  const limitX = scaleX.getPosition(inDistributionThreshold)
  const limitY = scaleY.getPosition(classConfidenceThreshold)

  return (
    <div className={styles.decisionMap}>
      <h2>Confidence and Outlier Score of Each Sample</h2>
      <p className="mb-2" id={`${id}-help`}>
        Each mark is a sample, and a larger mark is several samples with similar scores. Click or tap a mark, or drag across several, to see only these samples in the table below. A link under the map opens a sample that is chosen alone. With the keyboard, use the arrow keys and Enter.
        {!disabled && " Drag the round handles to move your two limits."}
      </p>
      <div className={styles.legend}>
        {Object.values(SAMPLE_CONDITIONS).map(condition => <Verdict key={condition} condition={condition} modelType={modelType}/>)}
      </div>

      <p className={styles.axisName}>↑ Class confidence: how sure the model is of the most likely class</p>
      <div className={styles.map} ref={mapRef} style={{height: HEIGHT}}>
        <div aria-hidden>
          <div className={styles.axes} style={{height: AXIS.y, left: AXIS.x}}/>
          {getTicks(inDistributionThreshold, scaleX.getPosition, 36).map(tick => (
            <span key={tick} className={`${styles.tickX} ${tick===inDistributionThreshold ? styles.limitValue : ""}`} style={{left: scaleX.getPosition(tick)}}>{tick}%</span>
          ))}
          {getTicks(classConfidenceThreshold, scaleY.getPosition, 20).map(tick => (
            <span key={tick} className={`${styles.tickY} ${tick===classConfidenceThreshold ? styles.limitValue : ""}`} style={{right: width - AXIS.x + 18, top: scaleY.getPosition(tick)}}>{tick}%</span>
          ))}
          <div className={styles.limit} style={{height: AXIS.y, left: limitX}}/>
          <div className={styles.limit} style={{left: AXIS.x, top: limitY, width: limitX - AXIS.x}}/>
        </div>

        <div
          aria-activedescendant={active && `${id}-option-${activeIndex}`}
          aria-describedby={`${id}-help`}
          aria-label="Samples on the map"
          aria-multiselectable
          className={styles.marks}
          onBlur={() => setActiveIndex(-1)}
          onKeyDown={onKeyDown}
          onPointerCancel={() => setArea(null)}
          onPointerDown={onPointerDown}
          onPointerLeave={() => setActiveIndex(-1)}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          ref={marksRef}
          role="listbox"
          tabIndex={0}
        >
          {[...marks].sort((a, b) => b.samples.length - a.samples.length).map((mark, i) => (
            <span
              key={i}
              aria-hidden
              className={`${verdictStyles.mark} ${verdictStyles[mark.condition]} ${mark===active ? styles.active : ""} ${mark.matchesFilters && (mark.isChosen || chosen.size===0) ? "" : styles.dim}`}
              style={{fontSize: 2*getRadius(mark), left: mark.x, top: mark.y}}
            />
          ))}
          {area && <div className={styles.area} style={getBox(area.from, area.to)}/>}
          {active && (
            <div
              key={activeIndex}
              aria-posinset={activeIndex + 1}
              aria-selected={active.isChosen}
              aria-setsize={options.length}
              className={styles.option}
              id={`${id}-option-${activeIndex}`}
              role="option"
              style={{
                left: active.x,
                transform: `translateX(${-100*active.x/width}%)`, //as far to the left of the mark as the mark is in the map
                [active.y > HEIGHT/2 ? "bottom" : "top"]: 20 + (active.y > HEIGHT/2 ? HEIGHT - active.y : active.y),
              }}
            >
              {describeMark(active, classConfidenceThreshold, inDistributionThreshold, modelType)}
            </div>
          )}
        </div>

        {!disabled && <>
          <LimitHandle
            label="Outlier Tolerance on the map"
            max={100}
            onChange={changeInDistributionThreshold}
            orientation="horizontal"
            style={{left: limitX, top: AXIS.y}}
            toPercent={({x}) => scaleX.getPercent(x)}
            value={inDistributionThreshold}
          />
          <LimitHandle
            label="Class Confidence Threshold on the map"
            max={99}
            onChange={changeClassConfidenceThreshold}
            orientation="vertical"
            style={{left: AXIS.x, top: limitY}}
            toPercent={({y}) => scaleY.getPercent(y)}
            value={classConfidenceThreshold}
          />
        </>}
      </div>
      <p className={`${styles.axisName} text-end`}>{getOutlierAxisName(modelType)} →</p>
      <p className="small mb-2">Both axes give more room to the values near 100%.</p>

      <div className={styles.choice}>
        <span role="status">{chosen.size > 0 && `Chosen: ${chosen.size} of ${samples.length} samples.`}</span>{" "}
        {chosen.size > 0 && <Button onClick={() => { setChosen(new Set()); marksRef.current?.focus() }} size="sm" variant="outline-secondary">Show all samples</Button>}{" "}
        {chosenSample && <Link className="btn btn-primary btn-sm" href={getUrl(chosenSample)} id="open-chosen-sample" prefetch={false}>Open sample {getSampleNumber(chosenSample)}</Link>}
      </div>
    </div>
  )
}


/** A handle that moves a limit when it is dragged, and with the keys of a slider */
function LimitHandle({label, max, onChange, orientation, style, toPercent, value}: {
  label: string,
  max: number,
  onChange: (n: number) => void,
  orientation: "horizontal" | "vertical",
  style: React.CSSProperties,
  toPercent: (point: Point) => number,
  value: number,
}) {
  const change = (n: number) => onChange(Math.round(Math.max(0, Math.min(max, n))))
  return (
    <div
      aria-label={label}
      aria-orientation={orientation}
      aria-valuemax={max}
      aria-valuemin={0}
      aria-valuenow={value}
      aria-valuetext={`${value}%`}
      className={styles.handle}
      onKeyDown={e => {
        const step = {ArrowDown: -1, ArrowLeft: -1, ArrowRight: 1, ArrowUp: 1, End: max, Home: -max, PageDown: -10, PageUp: 10}[e.key]
        if(step === undefined) return
        e.preventDefault()
        change(value + step)
      }}
      onPointerDown={e => e.currentTarget.setPointerCapture(e.pointerId)}
      onPointerMove={e => {
        if(e.currentTarget.hasPointerCapture(e.pointerId)) change(toPercent(getPoint(e, e.currentTarget.parentElement!)))
      }}
      role="slider"
      style={style}
      tabIndex={0}
    />
  )
}


const getBox = (from: Point, to: Point) => ({
  height: Math.abs(from.y - to.y),
  left: Math.min(from.x, to.x),
  top: Math.min(from.y, to.y),
  width: Math.abs(from.x - to.x),
})

function describeMark({condition, samples}: Mark, classConfidenceThreshold: number, inDistributionThreshold: number, modelType?: string) {
  const verdict = getVerdictName(condition, modelType)
  if(samples.length > 1) {
    const counts = Array.from(rollup(samples, group => group.length, getMostLikelyClass)).sort(([,a], [,b]) => b - a)
    if(counts.length > 3) counts.splice(3, Infinity, ["other classes", sum(counts.slice(3), ([, count]) => count)])
    return `${samples.length} samples, ${verdict}: ${counts.map(([label, count]) => `${label} (${count})`).join(", ")}`
  }
  const [sample] = samples
  const label = getMostLikelyClass(sample)
  return `${verdict}: ${label}, ${formatPercent(sample.classProbabilities[label], classConfidenceThreshold)} confident, outlier score ${formatPercent(sample.ood, inDistributionThreshold)}`
}
