// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import React from "react"
import Link from "next/link"
import Button from 'react-bootstrap/Button'

import formatTime from "@/utils/formatTime"
import { ROUTES } from "@/utils/routes"

import { useTraining } from "./TrainingProvider"

import styles from "./TrainingNotice.module.scss"

//Says how a training ended while the user was on another page
export default function TrainingNotice() {
  const {error, hasNews, hideNews, request, trainedModel} = useTraining()

  return (
    <div role="status">
      {hasNews && (
        <div id={styles.trainingNotice} className="box">
          <p><b>{request?.variables.newModelName}.eq {trainedModel ? "is trained" : "is not trained"}</b></p>
          <p>
            {error?.message}
            {trainedModel && `The training took ${formatTime(trainedModel.milliseconds)}.`}
            {trainedModel && trainedModel.warnings.length > 0 && " The training page shows EQUINE's remarks on it."}
          </p>
          <Link href={ROUTES.TRAINING} className="btn btn-primary btn-sm">Go to the training page</Link>
          {" "}
          <Button size="sm" variant="outline-secondary" onClick={hideNews}>Close</Button>
        </div>
      )}
    </div>
  )
}
