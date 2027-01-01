import { UploadModelDocument, UploadModelMutation, UploadModelMutationVariables, UploadSampleFileDocument, UploadSampleFileMutation, UploadSampleFileMutationVariables } from "@/graphql/generated"
import store from "@/redux/store"

import graphqlMultipartFormFetcher from "./graphqlMultipartFormFetcher"

//the file that this tab uploaded last under each name to each server
const uploadedFiles = new Map<string, File>()
const getKey = (name: string) => JSON.stringify([store.getState().uiSettings.serverUrl, name])

/** Upload the sample files, except for those that this tab uploaded before and did not replace since */
export const uploadNewSampleFiles = (sampleFiles: File[]) => (
  uploadModelAndSampleFiles(null, sampleFiles.filter(file => uploadedFiles.get(getKey(file.name)) !== file))
)

/**
 * Upload a model and/or sample files to the server in parallel Promises
 * @param uploadModelFile model file to upload, or null
 * @param sampleFiles     array of sample files to upload (can be empty)
 * @param replace         whether the model takes the place of another one with its name
 * @returns               result of Promise.all
 */
export default async function uploadModelAndSampleFiles(
  uploadModelFile: File | null,
  sampleFiles: File[],
  replace=false,
) {
  const uploadPromises:Promise<UploadModelMutation | UploadSampleFileMutation>[] = []

  /* Upload applicable model and sample files */
  const uploadingNewModel = uploadModelFile!==null
  if(uploadingNewModel) { //if we have a model file to upload
    uploadPromises.push( //upload the model file 
      graphqlMultipartFormFetcher<UploadModelMutation, UploadModelMutationVariables>(
        UploadModelDocument, 
        { modelFile: uploadModelFile, replace }
      )()
    )
  }
  sampleFiles.forEach(f => { //upload each sample file
    uploadedFiles.delete(getKey(f.name))
    uploadPromises.push(
      graphqlMultipartFormFetcher<UploadSampleFileMutation, UploadSampleFileMutationVariables>(
        UploadSampleFileDocument, 
        { file: f }
      )().then(data => {
        uploadedFiles.set(getKey(f.name), f)
        return data
      })
    )
  })
  return await Promise.all(uploadPromises) //wait for all the upload promises to resolve
}