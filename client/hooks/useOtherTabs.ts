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
      ? clearResults("The results are not in this browser anymore, because another tab removed them or stored another model under the name of their model.")
      : setKept({isKept: false, notice: "This browser does not keep these results anymore, because another tab has later ones. They are lost when you reload or close this tab, so download them if you need them."})
    ))
  }, [dispatch, isKept])
}
