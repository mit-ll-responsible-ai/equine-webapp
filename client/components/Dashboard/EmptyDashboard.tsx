// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import React from "react"
import Alert from 'react-bootstrap/Alert'
import Button from 'react-bootstrap/Button'
import Link from "next/link"
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faHome, faUpload } from '@fortawesome/free-solid-svg-icons'

import DocumentTitle from "@/components/DocumentTitle"
import { ClassProbabilitiesType, INPUT_DATA_TYPES, InputDataType, SampleType, rawSampleSchema } from "@/redux/inferenceSettings"
import { closeModal, showModal } from "@/redux/modal"
import { useAppDispatch, useAppSelector } from "@/redux/reduxHooks"

import useAddress from "@/hooks/useAddress"
import { useSetResults } from "@/hooks/useSetResults"

import packageJson from "@/package.json"
import ajvValidate from "@/utils/ajvValidate"
import getSampleNumber from "@/utils/getSampleNumber"
import { ROUTES } from "@/utils/routes"

import styles from "./Dashboard.module.scss"

const dashboardDataSchema = {
  $id: "/dashboardDataSchema",
  type: "object",
  properties: {
    inputDataType: {enum: INPUT_DATA_TYPES},
    modelName: {type: "string"},
    samples: {
      type: "array",
      items: {$ref: "/rawSampleSchema"},
    },
    version: {type: "string"},
  },
  required: ["modelName", "samples", "version"]
};

export type DashboardDataType = {
  inputDataType?: InputDataType, //undefined in the files of earlier versions
  modelName: string,
  runId: number,
  samples: SampleType[],
  version: string,
}


export default function EmptyDashboard() {
  const dispatch = useAppDispatch()
  const notice = useAppSelector(state => state.inferenceSettings.notice)
  const setResults = useSetResults()
  const linkedSample = useAddress().get("sample")

  const uploadDataFile = async (e:React.ChangeEvent<HTMLInputElement>) => {
    dispatch(showModal({ //open the modal
      canClose: false,
      header: "Reading File...",
    }))

    const files = e.target.files
    if(files && files[0]) { //if there are files
      const reader = new FileReader() //initialize a file reader
      reader.onload = async (evt) => { //on load callback
        try {
          if(typeof evt?.target?.result === "string") { //if the result is a string
            const data = JSON.parse(evt.target.result) as DashboardDataType //try to JSON parse the string

            ajvValidate([rawSampleSchema,dashboardDataSchema],data,"The uploaded file has an invalid schema.")
            const sampleWithoutClasses = data.samples.find(s => Object.keys(s.classProbabilities).length === 0)
            if(data.samples.length === 0) {
              throw new Error("The uploaded file has no data")
            }
            else if(sampleWithoutClasses) {
              throw new Error(`Sample ${getSampleNumber(sampleWithoutClasses)} of the uploaded file has no class probabilities. Download the data again from the dashboard, or delete this sample from the file.`)
            }
            else { //parsed data successfully
              if(data.version !== packageJson.version) {
                dispatch(showModal({ //show the modal with the error message
                  body: `The uploaded file version ${data.version} is different from the current app version ${packageJson.version}. You may encounter bugs.`,
                  canClose: true,
                  header: "Warning: Mismatching Versions",
                }))
              }
              else {
                dispatch(closeModal())
              }

              //this bit of code is for backwards compatibility
              //originally I (Harry) had been using a field called original_app_class
              data.samples.forEach((d: SampleType & {original_app_class?: ClassProbabilitiesType}) => {
                if(d.original_app_class) { //if the field original_app_class exists
                  d.classProbabilities = d.original_app_class //rename it to classProbabilities
                  delete d.original_app_class //delete original_app_class
                }

                //TODO test
                if(d.ood === undefined) { //if the ood is not defined
                  d.ood = 0 //manually set it to 0
                }
              })

              await setResults(data)
            }
          }
          else {
            throw new Error("There was an error reading the content of the file")
          }
        }
        catch(err) { //catch errors
          if(err instanceof Error) dispatch(showModal({ //show the modal with the error message
            body: err.message,
            canClose: true,
            header: "Error Reading File",
          }))
        }
      }
      reader.onerror = () => { //on error callback
        dispatch(showModal({ //show the modal with the error message
          canClose: true,
          header: "Error Reading File",
        }))
      }

      reader.readAsText(files[0]) //read the file as text
    }
    else {
      dispatch(showModal({
        canClose: true,
        header: "No File was Uploaded",
      }))
    }

    e.target.value = ""
  }

  return (
    <div id={styles.emptyDashboard}>
      <DocumentTitle title="Dashboard"/>
      <div>
        <div className="m-3 mx-auto" style={{maxWidth: "40rem"}}>
          <div role="status">{notice && <Alert variant="info">{notice}</Alert>}</div>
          {linkedSample !== null && <Alert variant="warning">This link opens sample {linkedSample} of a run, but this browser has no results. If you downloaded the data of the run, upload the JSON file below to open the sample. If not, analyze the files again and choose the sample in the table.</Alert>}
        </div>
        <div><b>You don&apos;t have any data for the dashboard yet. You can:</b></div>
        <br/>
        <div style={{marginBottom: "0.5em"}}>Go to the home page to run the pipeline</div>

        <Link href={ROUTES.LANDING}><Button>Home Page <FontAwesomeIcon icon={faHome}/></Button></Link>
        <br/><br/>
        <div>- or -</div>
        <br/>
        <div style={{marginBottom: "0.5em"}}>Upload a JSON data file you had previously downloaded</div>
        {/* btn-check hides the input and shows its focus on the label after it */}
        <input id="loadDataFile" className="btn-check" type="file" accept=".json" onChange={uploadDataFile}/>
        <label htmlFor="loadDataFile" className="btn btn-primary">Upload JSON File <FontAwesomeIcon icon={faUpload}/></label>
      </div>
    </div>
  )
}
