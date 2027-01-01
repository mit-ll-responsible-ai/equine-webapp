// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { useId, useMemo } from 'react'

import type { Point } from './getPoints'

import styles from "./ScatterUQ.module.scss"

type Props = {
  onChoose: (point: Point) => void,
  onEnter: (point: Point) => void,
  point?: Point, //the point that is chosen now
  points: Point[],
}

/** An invisible list over a plot, which chooses a point with the arrow keys and names it for screen readers */
export default function PointList({onChoose, onEnter, point, points}: Props) {
  const id = useId()
  const sorted = useMemo(() => [...points].sort((a, b) => a.x - b.x), [points])
  const index = point ? sorted.indexOf(point) : -1

  const onKeyDown = (e: React.KeyboardEvent) => {
    const newIndex = {
      ArrowDown: index + 1, ArrowRight: index + 1, ArrowLeft: index - 1, ArrowUp: index - 1, End: sorted.length, Home: 0,
    }[e.key]
    if(newIndex !== undefined) onChoose(sorted[Math.max(0, Math.min(sorted.length - 1, newIndex))])
    else if(e.key === "Enter" && point) onEnter(point)
    else return
    e.preventDefault()
  }

  return (
    <div aria-activedescendant={point && `${id}-${index}`} aria-label="Points of the plot from left to right" className={styles.pointList} onKeyDown={onKeyDown} role="listbox" tabIndex={0}>
      {point && <span key={index} aria-posinset={index + 1} aria-selected aria-setsize={sorted.length} className="visually-hidden" id={`${id}-${index}`} role="option">{point.name}</span>}
    </div>
  )
}
