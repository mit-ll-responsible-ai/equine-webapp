// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import React, { useEffect, useState } from "react"

import DecisionMap from "@/components/DecisionMap/DecisionMap"
import InfoTooltip from "@/components/InfoTooltip/InfoTooltip"
import type { SampleType } from "@/redux/inferenceSettings"
import { SAMPLE_CONDITIONS } from "@/utils/determineSampleCondition"
import getOutlierScoreText from "@/utils/getOutlierScoreText"
import getVerdictName from "@/utils/getVerdictName"

import styles from "./ControlBar.module.scss"

interface Props {
  changeClassConfidenceThreshold: (n: number) => void,
  changeInDistributionThreshold: (n: number) => void,
  chosen: Set<SampleType>, //the samples chosen on the map
  classConfidenceThreshold: number,
  disabled?: boolean, //whether the sliders are fixed
  filters: string[],
  getUrl: (sample: SampleType) => string, //the address of a sample
  inDistributionThreshold: number,
  modelType?: string,
  samples: SampleType[],
  setChosen: (samples: Set<SampleType>) => void,
}

const ControlBar = (props: Props) => {
  const {
    changeClassConfidenceThreshold,
    changeInDistributionThreshold,
    chosen,
    classConfidenceThreshold: initialClassConfidenceThreshold,
    disabled,
    filters,
    getUrl,
    inDistributionThreshold: initialInDistributionThreshold,
    modelType,
    samples,
    setChosen,
  } = props

  const [classConfidenceThreshold, setClassConfidenceThreshold] = useState<number>(initialClassConfidenceThreshold)
  const [inDistributionThreshold, setInDistributionThreshold] = useState<number>(initialInDistributionThreshold)
  

  useDebouncedChange(classConfidenceThreshold, initialClassConfidenceThreshold, changeClassConfidenceThreshold)
  useDebouncedChange(inDistributionThreshold, initialInDistributionThreshold, changeInDistributionThreshold)

  
  return (
    <div id={styles.controlBar}>
      <div id={styles.confidenceThresholdsContainer}>
        <div>
          <b>
            Outlier Tolerance: &nbsp;
            <InfoTooltip
              placement="bottom"
              tooltipContent={
                <>
                  <p>{getOutlierScoreText(modelType)}</p>
                  <p>{inDistributionThreshold===100 ? "At a tolerance of 100%, no sample is" : `Samples with a score of ${inDistributionThreshold}% or more are`} marked as &quot;{getVerdictName(SAMPLE_CONDITIONS.OOD, modelType)}&quot;. A lower tolerance marks more samples.</p>
                </>
              }
            />
          </b>
          <span>
            <input
              aria-label="Outlier Tolerance"
              disabled={disabled}
              max="100"
              min={0}
              onChange={e => setInDistributionThreshold(parseInt(e.target.value))}
              step={1}
              type="range"
              value={inDistributionThreshold}
            />
            &nbsp; {inDistributionThreshold}%
          </span>
        </div>

        <br/>

        <div>
          <b>
            Class Confidence Threshold: &nbsp;
            <InfoTooltip
              placement="bottom"
              tooltipContent={`"I want the model to be at least ${classConfidenceThreshold}% confident that the label is correct." Samples within your outlier tolerance are "Confident" if it is, and "Between classes" if not.`}
            />
          </b>
          <span>
            <input
              aria-label="Class Confidence Threshold"
              disabled={disabled}
              max="99"
              min={0}
              onChange={e => setClassConfidenceThreshold(parseInt(e.target.value))}
              step={1}
              type="range"
              value={classConfidenceThreshold}
            />
            &nbsp; {classConfidenceThreshold}%
          </span>
        </div>
      </div>

      <DecisionMap
        changeClassConfidenceThreshold={setClassConfidenceThreshold}
        changeInDistributionThreshold={setInDistributionThreshold}
        chosen={chosen}
        classConfidenceThreshold={classConfidenceThreshold}
        disabled={disabled}
        filters={filters}
        getUrl={getUrl}
        inDistributionThreshold={inDistributionThreshold}
        modelType={modelType}
        samples={samples}
        setChosen={setChosen}
      />
    </div>
  )
}

export default ControlBar


/**
 * Pass a value on once it stays the same for 250 ms
 * @param value       the value that the user changes
 * @param knownValue  the value that was passed on last
 * @param change      gets the new value
 */
const useDebouncedChange = (value: number, knownValue: number, change: (n: number) => void) => {
  useEffect(() => {
    if(value === knownValue) return
    const timeout = setTimeout(() => change(value), 250) //set the timeout
    return () => clearTimeout(timeout) //clear any previous timeout
  }, [change, knownValue, value])
}
