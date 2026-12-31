// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import type { InputDataType } from "@/redux/inferenceSettings"
import { ROUTES } from "./routes"

/** @returns the address of the picture, the video frame or the recording of a sample of a run */
export default function getInferenceSampleUrl(serverUrl: string, inputDataType: InputDataType, runId: number, dataIndex: number) {
  return `${serverUrl}${inputDataType === "Sound" ? ROUTES.API_INFERENCE_SOUND : ROUTES.API_INFERENCE_IMAGE}/${runId}/${dataIndex}`
}
