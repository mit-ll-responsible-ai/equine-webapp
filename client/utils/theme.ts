// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { isIn } from "./isIn"
import getLocalStorageItem from "./localStorage/getLocalStorageItem"
import LOCAL_STORAGE_KEYS from "./localStorage/localStorageKeys"

export const THEMES = ["system", "light", "dark"] as const
export type Theme = typeof THEMES[number]

export const DARK_SYSTEM_QUERY = "(prefers-color-scheme: dark)"

/** @returns the theme that the user chose. Earlier versions stored "true" for a chosen dark mode, and "false" without a choice */
export function getStoredTheme(): Theme {
  const stored = getLocalStorageItem(LOCAL_STORAGE_KEYS.darkMode, "system")
  if(stored === "true") return "dark"
  return isIn(THEMES, stored) ? stored : "system"
}

/** Gives the page its colors before the browser draws it. It runs in the head of the page, where the code of the app is not loaded yet */
export const THEME_SCRIPT = `(() => {
  let stored
  try { stored = localStorage.getItem("${LOCAL_STORAGE_KEYS.darkMode}") } catch {}
  const isDark = stored === "dark" || stored === "true" || (stored !== "light" && matchMedia("${DARK_SYSTEM_QUERY}").matches)
  document.documentElement.dataset.bsTheme = isDark ? "dark" : "light"
})()`
