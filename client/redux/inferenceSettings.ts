// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT

import type { InputData } from "@/graphql/generated"
import { createSlice, PayloadAction } from '@reduxjs/toolkit'

export const INPUT_DATA_TYPES = ["Tabular", "Image", "Video", "Sound"] as const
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


//the state without results, but with the last model and the choice for the next analysis
const clear = ({modelName, selectedInputDataType}: ReduxInferenceSettingsState, notice: string) => ({...INITIAL_STATE, modelName, notice, selectedInputDataType})

const inferenceSettingsSlice = createSlice({
  name: 'inferenceSettings',
  initialState: INITIAL_STATE,
  reducers: {
    //remove the results from this tab, and say why
    clearResults: (state, action: PayloadAction<string>) => clear(state, action.payload),
    //the same, if the results come from this model
    clearRunOf: (state, {payload}: PayloadAction<{modelName: string, notice: string, serverUrl: string}>) => (
      state.samples.length > 0 && state.modelName === payload.modelName && state.serverUrl === payload.serverUrl ? clear(state, payload.notice) : state
    ),
    //say why this tab has no results, if it has none
    explainNoResults: (state, action: PayloadAction<string>) => {
      if(state.samples.length === 0) state.notice = action.payload
    },
    setKept: (state, action: PayloadAction<{isKept: boolean, notice: string}>) => ({...state, ...action.payload}),
    setNotice: (state, action: PayloadAction<string>) => {
      state.notice = action.payload
    },
    setResults: (state, action: PayloadAction<Results>) => ({...action.payload, notice: "", selectedInputDataType: state.selectedInputDataType}),
    setSelectedInputDataType: (state, action: PayloadAction<InputDataType>) => {
      state.selectedInputDataType = action.payload
    },
  },
})

export const { clearResults, clearRunOf, explainNoResults, setKept, setNotice, setResults, setSelectedInputDataType } = inferenceSettingsSlice.actions
export default inferenceSettingsSlice.reducer
