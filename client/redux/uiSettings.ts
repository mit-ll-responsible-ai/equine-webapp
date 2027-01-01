// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { createSlice, PayloadAction } from '@reduxjs/toolkit'

import setLocalStorageItem from "@/utils/localStorage/setLocalStorageItem"
import LOCAL_STORAGE_KEYS from '@/utils/localStorage/localStorageKeys'
import getLocalStorageItem from '@/utils/localStorage/getLocalStorageItem'

export interface ReduxUiSettingsState {
  darkMode: boolean,
  serverUrl: string,
}

export function setupInitialState() {
  return {
    darkMode: false,
    serverUrl: getLocalStorageItem(LOCAL_STORAGE_KEYS.serverUrl, process.env.NEXT_PUBLIC_SERVER_URL || "http://127.0.0.1:8080"),
  }
}

export const INITIAL_STATE: ReduxUiSettingsState = setupInitialState()
setLocalStorageItem(LOCAL_STORAGE_KEYS.serverUrl, INITIAL_STATE.serverUrl)

const uiSettingsSlice = createSlice({
  name: 'uiSettings',
  initialState: INITIAL_STATE,
  reducers: {
    setServerUrl: (state, action: PayloadAction<string>) => {
      state.serverUrl = action.payload
      setLocalStorageItem(LOCAL_STORAGE_KEYS.serverUrl, state.serverUrl)
    },
    setDarkMode: (state, action: PayloadAction<boolean>) => {
      state.darkMode = action.payload
      setLocalStorageItem(LOCAL_STORAGE_KEYS.darkMode, state.darkMode)
    },
  },
})

export const { setServerUrl, setDarkMode } = uiSettingsSlice.actions
export default uiSettingsSlice.reducer