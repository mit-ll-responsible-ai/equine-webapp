// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT

import store from "@/redux/store"

const getServerUrl = () => store.getState().uiSettings.serverUrl

/** An error from the server's answer, with the argument of the request that it is about if the server names one */
export class GraphqlError extends Error {
  constructor(message: string, public argument?: string) {
    super(message)
  }
}

/**
 * Create a fetcher for a GraphQL query. The hooks in graphql/generated.ts use it.
 * @param query     query string
 * @param variables optional variables
 * @returns         an async function that sends the request and handles the response
 */
export function fetcher<TData, TVariables>(query: string, variables?: TVariables) {
  return () => fetchGraphql<TData>({
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify({ query, variables }),
  })
}

/**
 * Send a request to the GraphQL API of the server
 * @param init options for fetch
 * @returns    the data of the response
 */
export async function fetchGraphql<TData>(init: RequestInit): Promise<TData> {
  const serverUrl = getServerUrl()
  const res = await fetchFromServer(serverUrl + "/graphql", init)

  const json = await res.json().catch(() => {
    throw new Error(`The server at ${serverUrl} answered with status ${res.status} and without data. If this is your equine-webapp server, look for the error in its terminal. If not, change the Server URL on the Settings page.`)
  })
  if(json.errors) {
    const {extensions, message} = json.errors[0]
    throw new GraphqlError(message, extensions?.argument)
  }
  return json.data
}

/**
 * Call fetch, and explain what to do if there is no response
 * @param url   URL on the server
 * @param init  options for fetch
 * @returns     the response, which can have an error status
 */
export async function fetchFromServer(url: string, init?: RequestInit) {
  try {
    return await fetch(url, init)
  }
  catch {
    const files = init?.body instanceof FormData ? Array.from(init.body.values()).filter((v): v is File => v instanceof File) : []
    await Promise.all(files.map(file => file.slice(0, 1).arrayBuffer().catch(() => {
      throw new Error(`The file ${file.name} cannot be read, or it changed after you selected it. Remove it and select it again.`)
    })))
    throw new Error(`No answer from the server at ${getServerUrl()}. Start it with the command equine-webapp, or change the Server URL on the Settings page if it runs elsewhere.`)
  }
}
