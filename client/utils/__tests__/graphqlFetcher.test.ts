// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { beforeEach, expect, test, vi } from 'vitest'

import { fetcher } from "@/graphql/generated"
import store from "@/redux/store"
import { setServerUrl } from "@/redux/uiSettings"
import { downloadUrlAsFile } from "../downloadFile"
import graphqlMultipartFormFetcher from "../graphqlMultipartFormFetcher"

const upload = (readFile: () => Promise<unknown>) => graphqlMultipartFormFetcher("mutation { uploadFile }", {
  file: Object.assign(new File([], "a.csv"), {slice: () => ({arrayBuffer: readFile})}) //jsdom cannot read files
})
const REQUESTS:[string, () => Promise<unknown>][] = [
  ["query", fetcher("query { models { name } }")],
  ["upload", upload(async () => {})],
]
beforeEach(() => { store.dispatch(setServerUrl("http://server:1")) })

test.each([...REQUESTS, ["download", () => downloadUrlAsFile("http://server:1/api/models/a.eq", "a.eq")]])("a %s without an answer says how to start the server", async (_, request) => {
  vi.stubGlobal("fetch", async () => { throw new TypeError("Failed to fetch") })
  await expect(request()).rejects.toThrow(/No answer from the server at http:\/\/server:1\. .*equine-webapp.*Settings/)
})

test("an upload of a changed file asks to select it again", async () => {
  vi.stubGlobal("fetch", async () => { throw new TypeError("Failed to fetch") })
  await expect(upload(async () => { throw new Error() })()).rejects.toThrow(/a.csv .* changed .*select it again/)
})

test.each(REQUESTS)("a %s answered with a web page says what to check", async (_, request) => {
  vi.stubGlobal("fetch", async () => new Response("<!doctype html>", {status: 500}))
  await expect(request()).rejects.toThrow(/http:\/\/server:1 .*status 500.*Settings/)
})

test.each(REQUESTS)("a %s returns the data or the server's message", async (name, request) => {
  const fetched = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => new Response(JSON.stringify({data: 1})))
  vi.stubGlobal("fetch", fetched)
  const storage = vi.spyOn(window, "localStorage", "get").mockImplementation(() => { throw new DOMException("Access is denied.", "SecurityError") })
  expect(await request()).toBe(1)
  storage.mockRestore()
  expect(fetched.mock.calls[0][0]).toBe("http://server:1/graphql")
  expect(fetched.mock.calls[0][1].headers).toStrictEqual(name === "query" ? {"Content-Type": "application/json"} : undefined)
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify({errors: [{message: "No such model"}]}), {status: 400}))
  await expect(request()).rejects.toThrow("No such model")
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify({errors: [{message: "No such model", extensions: {argument: "modelName"}}]})))
  await expect(request()).rejects.toMatchObject({message: "No such model", argument: "modelName"})
})
