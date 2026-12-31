// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import React from "react"

import { ClassCounts, countClass, countVerdict } from "@/components/Dashboard/getClassCounts"
import Verdict from "@/components/Verdict/Verdict"
import { getClassFilter, getConditionFilter } from "@/hooks/useFilters"

import styles from "./Filters.module.scss"
import { Col, Row } from "react-bootstrap"
import { SAMPLE_CONDITIONS } from "@/utils/determineSampleCondition"

type Props = {
  classCounts: ClassCounts,
  filters: string[],
  labels: string[],
  modelType?: string,
  toggleFilter: (label:string) => void,
  setFilters: (filters: string[]) => void,
}


const Filters = ({
  classCounts,
  filters,
  labels,
  modelType,
  setFilters,
  toggleFilter,
}: Props) => {
  const renderCheckbox = (filter: string, name: React.ReactNode, count: number) => (
    <>
      <input id={filter} type="checkbox" checked={filters.includes(filter)} onChange={() => toggleFilter(filter)}/>
      {" "}<label htmlFor={filter}>{name} ({count})</label>
    </>
  )

  return (
    <div className="box">
      <div id={styles.filters}>
        <div>
          <div><b>Filter Samples</b></div>

          <div className={styles.selectDeselectContainer}>
            <button type="button" className={`btn p-0 ${styles.selectDeselectOption}`} onClick={() => setFilters([...labels])}>Select All</button>
            &nbsp; /
            &nbsp; <button type="button" className={`btn p-0 ${styles.selectDeselectOption}`} onClick={() => setFilters([])}>Deselect All</button>
          </div>

          <Row aria-label="Verdict" className="mb-2" role="group">
            {Object.values(SAMPLE_CONDITIONS).map(condition => (
              <Col key={condition} xs={12} sm="auto">
                {renderCheckbox(getConditionFilter(condition), <Verdict condition={condition} modelType={modelType}/>, countVerdict(classCounts, condition))}
              </Col>
            ))}
          </Row>

          <Row aria-label="Most likely class" role="group">
            {Object.keys(classCounts).sort().map(label => (
              <Col key={label} xs={6} md={3}>
                {renderCheckbox(getClassFilter(label), label, countClass(classCounts[label]))}
              </Col>
            ))}
          </Row>
        </div>
      </div>
    </div>
  )
}

export default Filters;
