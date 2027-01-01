// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { InputType } from "@/graphql/generated"

//what labeled data is, and how the server reads it
export const INPUTS = {
  [InputType.Picture]: {name: "pictures", option: "Pictures", reading: ".jpg, .png, .webp, .tif, .bmp or .gif files. The server cuts each picture to the size that the encoder reads."},
  [InputType.Sound]: {name: "recordings", option: "Sound", reading: ".wav, .mp3, .m4a, .flac, .ogg, .opus, .aac, .aif or .wma files. The server reads the first 10 seconds of each recording."},
  [InputType.Table]: {name: "rows", option: "Tables of numbers", reading: ""},
  [InputType.Video]: {name: "videos", option: "Videos", reading: ".mp4, .mov, .m4v, .webm, .mkv, .avi or .mpg files. The server reads some frames at equal distances from each video, mostly 16."},
}

/** @returns a number with what it counts, such as "3 pictures" or "1 picture" */
export function countInputs(count: number, inputType: InputType) {
  const {name} = INPUTS[inputType]
  return `${count} ${count === 1 ? name.slice(0, -1) : name}`
}

/** How a file says the class of each of its examples */
export default function LabeledDataFormat({inputType}: {inputType: InputType}) {
  if(inputType === InputType.Table) {
    return <>A .csv file needs headings, and one column with the heading &quot;label&quot; or &quot;labels&quot; that holds the class of each row: a name such as cat, or a whole number. All other columns must hold numbers.</>
  }
  const {name, reading} = INPUTS[inputType]
  return <>Put the {name} of each class in a folder with the name of the class, and upload the folders in one .zip file. They can be {reading}</>
}
