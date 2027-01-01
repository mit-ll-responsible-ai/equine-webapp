// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT

import React from "react"
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faLink,
} from '@fortawesome/free-solid-svg-icons'
import { Alert, Container, Form } from "react-bootstrap";

import RemoveResults from "@/components/RemoveResults";

import { useAppDispatch, useAppSelector } from "@/redux/reduxHooks";
import { setServerUrl, setTheme } from "@/redux/uiSettings";
import { THEMES } from "@/utils/theme";


const THEME_NAMES = {system: "Same as the system", light: "Light", dark: "Dark"}


export default function Settings() {
  const notice = useAppSelector(state => state.inferenceSettings.notice)
  const { serverUrl, theme: chosenTheme } = useAppSelector(state => state.uiSettings)

  const dispatch = useAppDispatch()


  return (
    <div style={{padding: "1em"}}>
      <Container>
        <h1 style={{textAlign:"center"}}>Settings</h1>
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

          <fieldset>
            <legend className="fs-6">Colors</legend>
            {THEMES.map(theme => (
              <Form.Check
                checked={theme === chosenTheme}
                id={`theme-${theme}`}
                inline
                key={theme}
                label={THEME_NAMES[theme]}
                name="theme"
                onChange={() => dispatch(setTheme(theme))}
                type="radio"
              />
            ))}
          </fieldset>
        </Form>

        <br/>
        <h2>Stored in This Browser</h2>
        <p>This browser stores the settings on this page, your two thresholds on the dashboard, and the results of your latest analysis or uploaded JSON file: the scores and the embedding of each sample, and the names of the model and the files. Everyone who uses this browser on this computer can open them. If you remove them, the files that you analyzed stay on the server.</p>
        <div role="status">{notice && <Alert variant="info">{notice}</Alert>}</div>
        <RemoveResults isKept/>
      </Container>
    </div>
  )
}
