// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { vi } from "vitest"

/**
 * Give the tests an indexedDB with one object store, which jsdom does not have. The changes of a transaction take effect together
 * @returns the values of the store by their keys as JSON, and the errors that opening it, putting and removing fail with
 */
export default function fakeIndexedDB() {
  const fake: {openError?: Error, putError?: Error, removeError?: Error, values: Map<string, unknown>} = {values: new Map()}

  const makeTransaction = () => {
    const changes: (() => void)[] = []
    let error: Error | undefined
    const change = (act: () => void, problem?: Error) => {
      changes.push(act)
      error ??= problem
      return {result: undefined}
    }
    const store = {
      clear: () => change(() => fake.values.clear(), fake.removeError),
      count: (key: unknown) => ({result: fake.values.has(JSON.stringify(key)) ? 1 : 0}),
      delete: (key: unknown) => change(() => fake.values.delete(JSON.stringify(key)), fake.removeError),
      getAll: () => ({result: structuredClone(Array.from(fake.values.values()))}),
      put: (value: unknown, key: unknown) => {
        const copy = structuredClone(value)
        return change(() => fake.values.set(JSON.stringify(key), copy), fake.putError)
      },
    }
    const transaction = {get error() { return error }, objectStore: () => store, onabort: () => {}, oncomplete: () => {}}
    setTimeout(() => {
      if(error) return transaction.onabort()
      changes.forEach(act => act())
      transaction.oncomplete()
    })
    return transaction
  }

  vi.stubGlobal("indexedDB", {open: () => {
    if(fake.openError) throw fake.openError
    const request = {onerror: () => {}, onsuccess: () => {}, onupgradeneeded: () => {}, result: {close: () => {}, createObjectStore: () => {}, transaction: makeTransaction}}
    setTimeout(() => { request.onupgradeneeded(); request.onsuccess() })
    return request
  }})
  return fake
}
