// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import React, { useEffect, useId, useState } from 'react'
import OverlayTrigger from 'react-bootstrap/OverlayTrigger'
import Tooltip from 'react-bootstrap/Tooltip'
import type { OverlayInjectedProps } from 'react-bootstrap/Overlay'
import { Placement } from 'react-bootstrap/esm/types'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faQuestionCircle } from '@fortawesome/free-solid-svg-icons'

import styles from "./InfoTooltip.module.scss"

type InfoTooltipProps = {
  children?:JSX.Element,
  placement?: Placement,
  tooltipContent: JSX.Element | string,
}

const InfoTooltip = (props:InfoTooltipProps) => {
  const id = useId()
  const [show, setShow] = useState<boolean>(false)
  useEffect(() => {
    if(!show) return
    const closeOnEscape = (e: KeyboardEvent) => { if(e.key === "Escape") setShow(false) }
    document.addEventListener("keydown", closeOnEscape)
    return () => document.removeEventListener("keydown", closeOnEscape)
  }, [show])

  return (
    <OverlayTrigger
      placement={props.placement || "right"}
      delay={{ show: 100, hide: 1000 }}
      onToggle={setShow}
      show={show}
      overlay={(bootstrapProps:OverlayInjectedProps) => (
        <Tooltip {...bootstrapProps} id={id}>
          {props.tooltipContent}
        </Tooltip>
      )}
    >
      {props.children || (
        <button type="button" aria-describedby={id} aria-label="Help" className={styles.infoTooltip}><FontAwesomeIcon icon={faQuestionCircle}/></button>
      )}
    </OverlayTrigger>
  )
}

export default InfoTooltip
