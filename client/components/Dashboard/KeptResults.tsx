// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import Alert from "react-bootstrap/Alert"

import RemoveResults from "@/components/RemoveResults"
import { useAppSelector } from "@/redux/reduxHooks"

/** What happened to the results of this tab and, if it has some, where they are stored, with a button that removes them */
export default function KeptResults({hasResults}: {hasResults: boolean}) {
  const {isKept, notice, serverUrl: resultsServerUrl} = useAppSelector(state => state.inferenceSettings)
  const serverUrl = useAppSelector(state => state.uiSettings.serverUrl)
  return (
    <>
      <div role="status">
        {notice && <Alert className="m-2" variant="warning">{notice}</Alert>}
        {hasResults && resultsServerUrl !== serverUrl && <Alert className="m-2" variant="warning">These results come from the server at {resultsServerUrl}, and this page now uses the one at {serverUrl}. Plots, images and measurements can be missing. Change the Server URL back on the Settings page, or analyze the files again.</Alert>}
      </div>
      {hasResults && (
        <div className="box">
          {isKept && "This browser keeps these results until you remove them, analyze other files or delete its data. Everyone who uses it on this computer can open them. "}
          {isKept === undefined && "This browser is storing these results. "}
          <RemoveResults isKept={isKept}/>
        </div>
      )}
    </>
  )
}
