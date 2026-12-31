// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { InputType } from "@/graphql/generated"
import type { InputDataType } from "@/redux/inferenceSettings"

//how the pages show what a model with a pretrained encoder reads
export const DATA_TYPE_OF_INPUTS: {[inputType in InputType]: InputDataType} = {
  [InputType.Picture]: "Image",
  [InputType.Sound]: "Sound",
  [InputType.Table]: "Tabular",
  [InputType.Video]: "Video",
}
