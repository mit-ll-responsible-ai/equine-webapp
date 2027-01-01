// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { useQuery } from "@tanstack/react-query"

import { DescribeMediaDocument, DescribeMediaQuery, DescribeMediaQueryVariables, InputType, fetcher } from "@/graphql/generated"
import { uploadNewSampleFiles } from "@/utils/uploadModelAndSampleFiles"

import { INPUTS, countInputs } from "./LabeledDataFormat"

/** Uploads the files of pictures, videos or recordings and asks the server for the classes in them */
export function useMediaDescription(inputType: InputType, files: File[]) {
  const {data, error, isFetching} = useQuery<DescribeMediaQuery["describeMedia"], Error>({
    enabled: inputType !== InputType.Table && files.length > 0,
    queryFn: async () => {
      await uploadNewSampleFiles(files)
      return (await fetcher<DescribeMediaQuery, DescribeMediaQueryVariables>(DescribeMediaDocument, {filenames: files.map(({name}) => name), inputType})()).describeMedia
    },
    queryKey: ["DescribeMedia", inputType, files.map(({lastModified, name, size}) => [name, size, lastModified])],
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: false,
    staleTime: Infinity,
  })
  return {description: data, error, isReading: isFetching}
}

/** What a training will learn from */
export default function MediaClasses({description: {classes, numOtherFiles}, inputType}: {description: DescribeMediaQuery["describeMedia"], inputType: InputType}) {
  return (
    <>
      <p className="mb-1">{classes.length === 1 ? "Only 1 class found. A model needs at least 2." : `${classes.length} classes found:`}</p>
      <ul>
        {classes.map(({label, numExamples}) => <li key={label}><b>{label}</b>: {countInputs(numExamples, inputType)}</li>)}
      </ul>
      {numOtherFiles > 0 && <p>Files that are left out, because they are no {INPUTS[inputType].name}: {numOtherFiles}</p>}
    </>
  )
}
