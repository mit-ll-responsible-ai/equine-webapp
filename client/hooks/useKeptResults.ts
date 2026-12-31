// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { useEffect, useState } from "react"

import { explainNoResults, setKept, setResults } from "@/redux/inferenceSettings"
import { useAppDispatch } from "@/redux/reduxHooks"
import { loadResults } from "@/utils/keptResults"

/**
 * Get the results that the browser keeps
 * @param hasResults  whether this tab has results already
 * @returns           whether the first look at the browser's storage is still to come
 */
export default function useKeptResults(hasResults: boolean) {
  const dispatch = useAppDispatch()
  const [isLoading, setIsLoading] = useState<boolean>(true)

  useEffect(() => {
    if(hasResults) return
    let isCurrent = true
    loadResults().then(({notice, results}) => {
      if(!isCurrent) return
      if(results) {
        dispatch(setResults(results))
        dispatch(setKept({isKept: true, notice}))
      }
      else if(notice) dispatch(explainNoResults(notice))
      setIsLoading(false)
    })
    return () => { isCurrent = false }
  }, [dispatch, hasResults])

  return isLoading
}
