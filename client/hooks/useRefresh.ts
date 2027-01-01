// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { useQueryClient } from "@tanstack/react-query"

import { clearRunOf } from "@/redux/inferenceSettings"
import { useAppDispatch } from "@/redux/reduxHooks"

/**
 * This hook brings the pages up to date after the server got a new model or new samples
 * @returns a function that asks the server again for the data that the current page shows and forgets the data of the
 *          other pages. If it gets the file name of the new model, it also clears the run of a model with that name.
 */
export default function useRefresh() {
  const dispatch = useAppDispatch()
  const queryClient = useQueryClient()

  return (newModelName?: string) => {
    if(newModelName) dispatch(clearRunOf(newModelName))
    queryClient.removeQueries({type: "inactive"})
    queryClient.invalidateQueries()
  }
}
