// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT

import React, { useId } from "react"
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faUpload, faTimes } from '@fortawesome/free-solid-svg-icons'

import copyArrayThenDelete from "@/utils/copyArrayThenDelete"

import { showModal } from "@/redux/modal"
import { useAppDispatch } from "@/redux/reduxHooks"

import InputError from "@/components/Input/InputError"


export default function UploadSampleFiles({
  error,
  sampleFiles,
  setSampleFiles,
  title,
}: {
  error?: string, //why the server refused the files
  sampleFiles: File[],
  setSampleFiles: React.Dispatch<React.SetStateAction<File[]>>,
  title: string,
}) {
  const dispatch = useAppDispatch()
  const errorId = useId()

  const selectSampleFiles = async (e:React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if(files) {
      const alreadyExistFileNames:string[] = []
      const newFilesToUpload = Array.from(files).filter(newFile => {
        const isNewFileName = sampleFiles.find(f => f.name ===newFile.name) === undefined
        if(isNewFileName) {
          return true
        }

        alreadyExistFileNames.push(newFile.name)
        return false
      })

      setSampleFiles(sampleFiles.concat(newFilesToUpload))

      if(alreadyExistFileNames.length > 0) {
        dispatch(showModal({
          body: (
            <ul>
              {alreadyExistFileNames.map((name, i) =>
                <li key={i}>{name}</li>
              )}
            </ul>
          ),
          canClose: true,
          header: "You have already selected these files to be uploaded",
        }))
      }
    }

    //this is important for allowing the user to select the same file
    //so that the onChange event fires every time
    //ie the user mistakenly deleted a file, then wants to re-add it
    //https://stackoverflow.com/questions/12030686/html-input-file-selection-event-not-firing-upon-selecting-the-same-file
    e.target.value = ""
  }

  const deleteSampleFile = (fileIndex: number) => {
    if(sampleFiles[fileIndex]) {
      setSampleFiles(copyArrayThenDelete(sampleFiles, fileIndex))
    }
  }


  return (
    <div>
      <div>
        {/* btn-check hides the input and shows its focus on the label after it */}
        <input
          aria-describedby={error && errorId}
          aria-invalid={Boolean(error)}
          className="btn-check"
          id="loadSampleFiles"
          multiple
          onChange={selectSampleFiles}
          type="file"
        />
        <label htmlFor="loadSampleFiles" className="btn btn-primary">{title} <FontAwesomeIcon icon={faUpload}/></label>
      </div>

      <div>
        {sampleFiles && Array.from(sampleFiles).map((f,i) =>
          <div key={i}>
            {f.name}
            &nbsp;<button type="button" aria-label={`Remove ${f.name}`} className="btn border-0 p-0 icon remove" onClick={() => deleteSampleFile(i)}>
              <FontAwesomeIcon icon={faTimes}/>
            </button>
          </div>
        )}
      </div>

      <InputError error={error} id={errorId}/>
    </div>
  )
}
