// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { vi } from "vitest"

/**
 * Give the tests an indexedDB, which jsdom does not have. It holds one value for each key of one object store
 * @returns the values, and the error that opening the database or writing to it fails with
 */
export default function fakeIndexedDB() {
  const fake: {openError?: Error, values: Map<string, unknown>, writeError?: Error} = {values: new Map()}

  const makeTransaction = (mode: string) => {
    const transaction = {error: null as Error | null, objectStore: () => ({delete: remove, get, put}), onabort: () => {}, oncomplete: () => {}}
    const finish = (result: unknown, commit = () => {}) => {
      setTimeout(() => {
        if(mode === "readwrite" && fake.writeError) {
          transaction.error = fake.writeError
          return transaction.onabort()
        }
        commit()
        transaction.oncomplete()
      })
      return {result}
    }
    const get = (key: string) => finish(structuredClone(fake.values.get(key)))
    const put = (value: unknown, key: string) => {
      const copy = structuredClone(value)
      return finish(key, () => fake.values.set(key, copy))
    }
    const remove = (key: string) => finish(undefined, () => fake.values.delete(key))
    return transaction
  }

  vi.stubGlobal("indexedDB", {open: () => {
    if(fake.openError) throw fake.openError
    const request = {onerror: () => {}, onsuccess: () => {}, onupgradeneeded: () => {}, result: {close: () => {}, createObjectStore: () => {}, transaction: (_: string, mode: string) => makeTransaction(mode)}}
    setTimeout(() => { request.onupgradeneeded(); request.onsuccess() })
    return request
  }})
  return fake
}
