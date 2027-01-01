// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import React, { useId } from 'react'

import Form from 'react-bootstrap/Form'

import InputError from './InputError'

type Props = {
  error: string, //empty if the value is valid
  helpId?: string, //id of a text that explains the input
  inputMode?: "numeric",
  onChange: (value: string) => void,
  placeholder?: string,
  value: string,
}

//A text input and its error, for a Form.Group
export default function ValidatedInput({error, helpId, onChange, ...props}: Props) {
  const errorId = useId()
  return (
    <>
      <Form.Control
        {...props}
        aria-describedby={[helpId, error && errorId].filter(Boolean).join(" ") || undefined}
        aria-invalid={error !== ""}
        isInvalid={error !== ""}
        onChange={e => onChange(e.target.value)}
        type="text"
      />
      <InputError error={error} id={errorId}/>
    </>
  )
}
