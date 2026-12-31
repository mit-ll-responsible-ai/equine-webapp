// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { useQueryClient } from "@tanstack/react-query"

import { clearRunOf, explainNoResults } from "@/redux/inferenceSettings"
import { useAppDispatch, useAppSelector } from "@/redux/reduxHooks"
import { removeResultsOf } from "@/utils/keptResults"

/**
 * This hook brings the pages up to date after the server got a new model or new samples
 * @returns a function that asks the server again for the data that the current page shows and forgets the data of the
 *          other pages. If it gets the file name of the new model, it also removes the run of a model with that name from
 *          this tab and from the browser.
 */
export default function useRefresh() {
  const dispatch = useAppDispatch()
  const queryClient = useQueryClient()
  const serverUrl = useAppSelector(state => state.uiSettings.serverUrl)

  return (newModelName?: string) => {
    if(newModelName) {
      const model = {modelName: newModelName, serverUrl}
      const notice = `The results of the model ${newModelName} are removed, because another model was stored under its name.`
      dispatch(clearRunOf({...model, notice}))
      removeResultsOf(model).then(wereKept => wereKept && dispatch(explainNoResults(notice)), () => {})
    }
    queryClient.removeQueries({type: "inactive"})
    queryClient.invalidateQueries()
  }
}
