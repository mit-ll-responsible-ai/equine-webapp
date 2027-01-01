// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { useSyncExternalStore } from "react"

import { useAppSelector } from "@/redux/reduxHooks"
import { DARK_SYSTEM_QUERY } from "@/utils/theme"

const subscribe = (onChange: () => void) => {
  const system = window.matchMedia(DARK_SYSTEM_QUERY)
  system.addEventListener("change", onChange)
  return () => system.removeEventListener("change", onChange)
}

/** @returns whether the user chose dark colors, or the system has them if the user chose none. undefined until the browser says it */
export default function useDarkMode() {
  const theme = useAppSelector(state => state.uiSettings.theme)
  const isSystemDark = useSyncExternalStore(subscribe, () => window.matchMedia(DARK_SYSTEM_QUERY).matches, () => undefined)
  return theme === "system" ? isSystemDark : theme === "dark"
}
