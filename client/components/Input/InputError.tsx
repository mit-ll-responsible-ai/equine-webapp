// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import React from 'react'

type Props = {
  error?: React.ReactNode,
  id?: string,
}

const InputError = (props: Props) => (
  props.error
  ? <div id={props.id} role="alert" className="text-danger" style={{fontSize: "0.9em"}}>{props.error}</div>
  : null
)

export default InputError