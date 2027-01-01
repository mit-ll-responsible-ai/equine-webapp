// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import React, { useCallback, useEffect, useState } from "react"

import { useAppDispatch, useAppSelector } from "@/redux/reduxHooks"
import { toggleOodColorMode } from "@/redux/uiSettings"

import InfoTooltip from "@/components/InfoTooltip/InfoTooltip"
import getOutlierScoreText from "@/utils/getOutlierScoreText"

import styles from "./ControlBar.module.scss"

interface Props {
  changeClassConfidenceThreshold: (n: number) => void,
  changeInDistributionThreshold: (n: number) => void,
  classConfidenceThreshold: number,
  disabled?: boolean, //whether the sliders are fixed
  inDistributionThreshold: number,
  modelType?: string,
}

const ControlBar = (props: Props) => {
  const {
    changeClassConfidenceThreshold,
    changeInDistributionThreshold,
    classConfidenceThreshold: initialClassConfidenceThreshold,
    disabled,
    inDistributionThreshold: initialInDistributionThreshold,
    modelType,
  } = props

  const dispatch = useAppDispatch()
  const oodColorMode = useAppSelector(state => state.uiSettings.oodColorMode)

  const [classConfidenceThreshold, setClassConfidenceThreshold] = useState<number>(initialClassConfidenceThreshold)
  const [inDistributionThreshold, setInDistributionThreshold] = useState<number>(initialInDistributionThreshold)
  

  useDebouncedEffect(
    () => changeClassConfidenceThreshold(classConfidenceThreshold),
    250,
    [classConfidenceThreshold]
  )

  useDebouncedEffect(
    () => changeInDistributionThreshold(inDistributionThreshold),
    250,
    [inDistributionThreshold]
  )

  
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
                  <p>Screen out predictions for data that the model may not have seen before.</p>
                  <p>{getOutlierScoreText(modelType)}</p>
                  <p>{inDistributionThreshold===100 ? "At a tolerance of 100%, no sample is moved" : `Samples with a score of ${inDistributionThreshold}% or more are moved`} to &quot;out of distribution&quot; (OOD).
                  A high tolerance lets the model make its best guess from its known classes; a low tolerance filters out more outliers to OOD.</p>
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

          <div>
            <label htmlFor="oodColorCheckbox"><b>Enable Outlier Color Scale:</b></label>&nbsp;
            <input
              checked={oodColorMode}
              id="oodColorCheckbox"
              onChange={e => dispatch(toggleOodColorMode())}
              type="checkbox"
            />
          </div>
        </div>

        <br/>

        <div>
          <b>
            Class Confidence Threshold: &nbsp;
            <InfoTooltip
              placement="bottom"
              tooltipContent={`"I want the model to be at least ${classConfidenceThreshold}% confident that the label is correct."`}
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
    </div>
  )
}

export default ControlBar


//https://stackoverflow.com/questions/54666401/how-to-use-throttle-or-debounce-with-react-hook/54666498
const useDebouncedEffect = (effect:(...args: any[]) => any, delay: number, deps: any[]) => {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const callback = useCallback(effect, deps)

  useEffect(() => {
    const timeout = setTimeout(callback, delay) //set the timeout
    return () => clearTimeout(timeout) //clear any previous timeout
  }, [callback, delay])
}