// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import React, { createContext, useCallback, useContext, useRef, useState } from "react"

import { useMutation } from "@tanstack/react-query"

import useRefresh from "@/hooks/useRefresh"
import { showModal } from "@/redux/modal"
import { useAppDispatch } from "@/redux/reduxHooks"
import getReplaceQuestion from "@/utils/getReplaceQuestion"
import graphqlMultipartFormFetcher from "@/utils/graphqlMultipartFormFetcher"
import uploadModelAndSampleFiles, { uploadNewSampleFiles } from "@/utils/uploadModelAndSampleFiles"

import {
  InputType,
  StartTrainingDocument,
  StartTrainingMutation,
  StartTrainingMutationVariables
} from "@/graphql/generated"


const INITIAL_FORM = {
  activation: "relu",
  embOutDim: "",
  embOutDimAutoDetect: true,
  encoder: "", //empty is the first public one
  episodes: "", //empty uses the server's default for the model type
  hiddenSizesText: "64, 64",
  inputType: InputType.Table,
  newModelName: "My New Model",
  sampleFiles: [] as File[],
  supportSize: "", //empty uses the server's default for the model type
  trainModelType: "EquineProtonet" as "EquineGP" | "EquineProtonet",
}

type TrainingRequest = {
  files: File[],
  start: number, //the time of the start in milliseconds
  variables: StartTrainingMutationVariables,
}

type TrainedModel = {
  milliseconds: number, //how long the training took
  modelName: string,
  warnings: string[],
}

//The form of the training page and its last training, which stay when the user goes to another page
function useTrainingState() {
  const [form, setForm] = useState(INITIAL_FORM)
  const [hasNews, setHasNews] = useState<boolean>(false) //whether a training ended while another page was shown
  const [isUploading, setIsUploading] = useState<boolean>(false)
  const isPageShown = useRef<boolean>(false)
  const dispatch = useAppDispatch()
  const refresh = useRefresh()

  const {data:trainedModel, error, isLoading:isTraining, mutate:startTraining, reset, variables:request} = useMutation<TrainedModel, Error, TrainingRequest>({
    mutationFn: async ({files, start, variables}) => {
      setIsUploading(true)
      //pictures, videos and recordings are uploaded when they are selected
      await (variables.inputType === InputType.Table ? uploadModelAndSampleFiles(null, files) : uploadNewSampleFiles(files)).finally(() => setIsUploading(false))

      const data = await graphqlMultipartFormFetcher<StartTrainingMutation, StartTrainingMutationVariables>(
        StartTrainingDocument, variables
      )()
      if(!data.startTraining.success) {
        throw new Error("Training was not successful")
      }
      refresh(variables.newModelName + ".eq")
      return {milliseconds: Date.now() - start, modelName: variables.newModelName, warnings: data.startTraining.warnings}
    },
    onError: (error, {files, variables}) => {
      const question = getReplaceQuestion(
        error, `${variables.newModelName}.eq`, () => startTraining({files, start: Date.now(), variables: {...variables, replace: true}}), "choose another name and start the training again",
      )
      if(!question) return setHasNews(!isPageShown.current)
      reset()
      dispatch(showModal(question))
    },
    onSuccess: () => setHasNews(!isPageShown.current),
  })

  //every change of the form removes the error of the last training, whichever field it is about
  const changeForm = (changes: Partial<typeof INITIAL_FORM>) => {
    reset()
    setForm(form => ({...form, ...changes}))
  }

  const hideNews = useCallback(() => setHasNews(false), [])
  //the training page calls this when it comes on the screen, and the returned function when it leaves
  const showPage = useCallback(() => {
    isPageShown.current = true
    hideNews()
    return () => { isPageShown.current = false }
  }, [hideNews])

  return {
    changeForm, error, form, hasNews, hideNews, isTraining, isUploading, request, showPage, startTraining, trainedModel,
    trainAnother: () => changeForm({newModelName: INITIAL_FORM.newModelName, sampleFiles: []}),
  }
}

const TrainingContext = createContext({} as ReturnType<typeof useTrainingState>)

export const useTraining = () => useContext(TrainingContext)

export default function TrainingProvider({children}: {children: React.ReactNode}) {
  return <TrainingContext.Provider value={useTrainingState()}>{children}</TrainingContext.Provider>
}
