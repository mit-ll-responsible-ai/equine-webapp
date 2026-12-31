// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import Alert from "react-bootstrap/Alert"

import RemoveResults from "@/components/RemoveResults"
import { useAppSelector } from "@/redux/reduxHooks"

/** What the user should know about the results of this tab, beside the results */
export function ResultsNotices() {
  const {notice, serverUrl: resultsServerUrl} = useAppSelector(state => state.inferenceSettings)
  const serverUrl = useAppSelector(state => state.uiSettings.serverUrl)
  return (
    <div role="status">
      {notice && <Alert className="m-2" variant="warning">{notice}</Alert>}
      {resultsServerUrl !== serverUrl && <Alert className="m-2" variant="warning">These results come from the server at {resultsServerUrl}, and this page now uses the one at {serverUrl}. Plots, images and measurements can be missing. Change the Server URL back on the Settings page, or analyze the files again.</Alert>}
    </div>
  )
}

/** Where the results are stored and who can open them, with a button that removes them */
export function StorageText() {
  const isKept = useAppSelector(state => state.inferenceSettings.isKept)
  return (
    <p className="mb-0 mt-3">
      {isKept && "This browser keeps these results until you remove them, analyze other files or delete the data of this page. A private window forgets them when you close it. Everyone who uses this browser on this computer can open them. "}
      {isKept === undefined && "This browser is storing these results. "}
      <RemoveResults isKept={isKept}/>
    </p>
  )
}
