// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT

import type { InputData } from "@/graphql/generated"
import { createSlice, PayloadAction } from '@reduxjs/toolkit'

export const INPUT_DATA_TYPES = ["Tabular", "Image"] as const
export type InputDataType = typeof INPUT_DATA_TYPES[number]

export interface ReduxInferenceSettingsState {
  inputDataType: InputDataType,
  modelName: string,
  runId: number,
  samples: SampleType[],
}

const INITIAL_STATE: ReduxInferenceSettingsState = {
  inputDataType: "Tabular",
  modelName: "",
  runId: -1,
  samples: [],
}



export type ClassProbabilitiesType = {
  [label:string]: number
}

export type SampleType = {
  classProbabilities: ClassProbabilitiesType,
  coordinates: number[],
  inputData: InputData,
  ood: number, //out of distribution
}

export const rawSampleSchema = { //TODO
  $id: "/rawSampleSchema",
  type: "object",
  properties: {
    classProbabilities: {
      type: "object",
      additionalProperties: {
        type: "number", minimum: 0, maximum: 1
      }
    },
    inputData: {
      type: "object",
      properties: { dataIndex: { type: "integer", minimum: 0 } },
      required: ["dataIndex"],
    },
    ood: { type: "number", minimum: 0, maximum: 1 },
  },
  required: [
    "classProbabilities", "inputData", "ood"
  ]
}


const inferenceSettingsSlice = createSlice({
  name: 'inferenceSettings',
  initialState: INITIAL_STATE,
  reducers: {
    //clear the run if it comes from this model
    clearRunOf: (state, action: PayloadAction<string>) => {
      if(state.modelName === action.payload) {
        state.runId = INITIAL_STATE.runId
        state.samples = INITIAL_STATE.samples
      }
    },
    setInputDataType: (state, action: PayloadAction<InputDataType>) => {
      state.inputDataType = action.payload
    },
    setModelName: (state, action: PayloadAction<string>) => {
      state.modelName = action.payload
    },
    setRunId: (state, action: PayloadAction<number>) => {
      state.runId = action.payload
    },
    setSamples: (state, action: PayloadAction<SampleType[]>) => {
      state.samples = action.payload
    },
  },
})

export const { clearRunOf, setInputDataType, setModelName, setRunId, setSamples } = inferenceSettingsSlice.actions
export default inferenceSettingsSlice.reducer
