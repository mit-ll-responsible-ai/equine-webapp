// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import React from "react"
import { InputDataType } from "@/redux/inferenceSettings";
import { FeatureDataQuery, ScatterUQDataProps } from "./types";
import { useQuery } from "@tanstack/react-query";

type RenderInputProps = {
  dataIndex: number,
  getInferenceSampleImageSrc?: ScatterUQDataProps["getInferenceSampleImageSrc"],
  getInferenceSampleTabularData?: ScatterUQDataProps["getInferenceSampleTabularData"],
  getSupportExampleImageSrc?: ScatterUQDataProps["getSupportExampleImageSrc"],
  getSupportExampleTabularData?: ScatterUQDataProps["getSupportExampleTabularData"],
  inputDataType: InputDataType,
}

export default function RenderInput(props:RenderInputProps) {
  if(props.inputDataType === "Image") {
    return <RenderInputAsImage {...props}/>
  }
  //if you want to render other input types, create a new component to handle that
  const { dataIndex, getInferenceSampleTabularData, getSupportExampleTabularData } = props
  const getQuery = getInferenceSampleTabularData || getSupportExampleTabularData
  if(!getQuery || (getInferenceSampleTabularData && getSupportExampleTabularData)) {
    const text = "The RenderInput component expects either getInferenceSampleTabularData or getSupportExampleTabularData props to be defined, and not both"
    console.warn(text)
    return <p>{text}</p>
  }
  return <QueryAndRenderInputAsTabular {...getQuery(dataIndex)}/>
}




function RenderInputAsImage({
  dataIndex,
  getInferenceSampleImageSrc,
  getSupportExampleImageSrc,
}:RenderInputProps) {
  if(getInferenceSampleImageSrc && getSupportExampleImageSrc) {
    const text = "The RenderInputAsImage component expects either getInferenceSampleImageSrc or getSupportExampleImageSrc props to be defined, but not both to be defined"
    console.warn(text)
    return <p>{text}</p>
  }
  else if(getInferenceSampleImageSrc) {
    return (
      <img src={getInferenceSampleImageSrc(dataIndex)} alt="inference sample"/>
    )
  }
  else if(getSupportExampleImageSrc) {
    return (
      <img src={getSupportExampleImageSrc(dataIndex)} alt="support example"/>
    )
  }
  else {
    const text = "The RenderInputAsImage component expects either getInferenceSampleImageSrc or getSupportExampleImageSrc props to be defined, but both are undefined"
    console.warn(text)
    return <p>{text}</p>
  }
}




//In React we're not supposed to conditionally use hooks
//Instead this parent component picks which respective child component to render
//An each child component uses a different hook
function QueryAndRenderInputAsTabular(query:FeatureDataQuery) {
  const {data, error, isLoading} = useQuery(query)
  if(isLoading) {
    return <p>Loading...</p>
  }
  else if(data) {
    const formattedData = data.columnHeaders.reduce((acc, heading, i) => {
      if(i < data.featureData.length) {
        const value = data.featureData[i]
        acc[heading] = parseFloat(Math.abs(value) < 1 ? value.toPrecision(4) : value.toFixed(2))
      }
      return acc
    }, {} as {[key:string]: number})

    return (
      <pre>
        {JSON.stringify(formattedData, undefined, 2)}
      </pre>
    )
  }
  else if(error) {
    if(error instanceof Error) {
      return <p>{error.message}</p>
    }
  }
  
  return <p>Something in the component went wrong</p>
}

