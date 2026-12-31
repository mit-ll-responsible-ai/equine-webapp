// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import Button from "react-bootstrap/Button"

import { clearResults, setNotice } from "@/redux/inferenceSettings"
import { useAppDispatch } from "@/redux/reduxHooks"
import { removeResults } from "@/utils/keptResults"

/**
 * A button that removes the results from this tab
 * @param isKept  whether to remove the results from the browser too, undefined while it stores them
 */
export default function RemoveResults({isKept}: {isKept?: boolean}) {
  const dispatch = useAppDispatch()
  const remove = async () => {
    const {isRemoved, notice} = isKept ? await removeResults() : {isRemoved: true, notice: "The results are removed from this tab."}
    dispatch(isRemoved ? clearResults(notice) : setNotice(notice))
  }
  return <Button disabled={isKept === undefined} onClick={remove} size="sm" variant="outline-secondary">Remove These Results</Button>
}
