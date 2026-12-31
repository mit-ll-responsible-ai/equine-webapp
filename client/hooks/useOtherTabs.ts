// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { useEffect } from "react"

import { clearResults, setKept } from "@/redux/inferenceSettings"
import { useAppDispatch, useAppSelector } from "@/redux/reduxHooks"
import { followOtherTabs } from "@/utils/keptResults"

/** Tell the user when another tab removes the kept results that this tab has, or stores others in their place */
export default function useOtherTabs() {
  const dispatch = useAppDispatch()
  const isKept = useAppSelector(state => state.inferenceSettings.isKept)

  useEffect(() => {
    if(!isKept) return
    return followOtherTabs(change => dispatch(change === "removed"
      ? clearResults("Another tab removed the results from this browser.")
      : setKept({isKept: false, notice: "Another tab stored later results in this browser, which keeps only the latest ones. The results here are lost when you reload or close this tab, so download them if you need them."})
    ))
  }, [dispatch, isKept])
}
