// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT

import React from "react"
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faLink,
  faMoon,
} from '@fortawesome/free-solid-svg-icons'
import { Alert, Container, Form } from "react-bootstrap";

import RemoveResults from "@/components/RemoveResults";

import { useAppDispatch, useAppSelector } from "@/redux/reduxHooks";
import { setServerUrl, setDarkMode } from "@/redux/uiSettings";


export default function Settings() {
  const darkMode = useAppSelector(state => state.uiSettings.darkMode)
  const notice = useAppSelector(state => state.inferenceSettings.notice)
  const serverUrl = useAppSelector(state => state.uiSettings.serverUrl)

  const dispatch = useAppDispatch()


  return (
    <div style={{padding: "1em"}}>
      <Container>
        <h2 style={{textAlign:"center"}}>Settings</h2>
        <br/>
        <Form>
          <Form.Group controlId="formBasicEmail">
            <Form.Label>Server URL <FontAwesomeIcon icon={faLink}/></Form.Label>
            <Form.Control
              type="text"
              placeholder="Enter server url, ex: http://localhost:8080"
              onChange={(e) => dispatch(setServerUrl(e.target.value))}
              value={serverUrl}
            />
          </Form.Group>

          <br/>
          
          <Form.Group>
            <Form.Check 
              checked={darkMode}
              id="dark-mode-switch"
              label={<>Dark Mode <FontAwesomeIcon icon={faMoon}/></>}
              onChange={() => dispatch(setDarkMode(!darkMode))}
              type="switch"
            />
          </Form.Group>
        </Form>

        <br/>
        <h3>Stored in This Browser</h3>
        <p>This browser stores the settings on this page, your two thresholds on the dashboard, and the results of your latest analysis or uploaded JSON file: the scores and the embedding of each sample, and the names of the model and the files. Everyone who uses this browser on this computer can open them. If you remove them, the files that you analyzed stay on the server.</p>
        <div role="status">{notice && <Alert variant="info">{notice}</Alert>}</div>
        <RemoveResults isKept/>
      </Container>
    </div>
  )
}
