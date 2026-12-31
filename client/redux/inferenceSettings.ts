// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT

import type { InputData } from "@/graphql/generated"
import { createSlice, PayloadAction } from '@reduxjs/toolkit'

export const INPUT_DATA_TYPES = ["Tabular", "Image"] as const
export type InputDataType = typeof INPUT_DATA_TYPES[number]

//what an analysis gives, or an uploaded file. A change of this type needs a new FORMAT in utils/keptResults.ts
export type Results = {
  dateTrained?: string, //when the model was trained, if the server said it
  inputDataType: InputDataType,
  modelName: string,
  runId: number,
  samples: SampleType[],
  serverUrl: string, //the server that has the model
}

export interface ReduxInferenceSettingsState extends Results {
  isKept?: boolean, //whether the browser stores the results, undefined until it is done
  notice: string, //what happened to the results of this tab, for the user
  selectedInputDataType: InputDataType, //of the files of the next analysis
}

const INITIAL_STATE: ReduxInferenceSettingsState = {
  inputDataType: "Tabular",
  modelName: "",
  notice: "",
  runId: -1,
  samples: [],
  selectedInputDataType: "Tabular",
  serverUrl: "",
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
    //remove the results from this tab, and say why
    clearResults: (state, action: PayloadAction<string>) => ({...INITIAL_STATE, notice: action.payload, selectedInputDataType: state.selectedInputDataType}),
    setKept: (state, action: PayloadAction<{isKept: boolean, notice: string}>) => ({...state, ...action.payload}),
    setResults: (state, action: PayloadAction<Results>) => ({...action.payload, notice: "", selectedInputDataType: state.selectedInputDataType}),
    setSelectedInputDataType: (state, action: PayloadAction<InputDataType>) => {
      state.selectedInputDataType = action.payload
    },
  },
})

export const { clearResults, clearRunOf, setKept, setResults, setSelectedInputDataType } = inferenceSettingsSlice.actions
export default inferenceSettingsSlice.reducer
