// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import type { Results } from "@/redux/inferenceSettings"

const FORMAT = 1 //another number for each change of the type Results
const NAME = "equine-results" //of the database, its object store, its only value and the channel between the tabs
const SHOWN = "resultsSavedAt" //in the session storage: when the results that this tab showed last were stored

type KeptResults = {format: number, results: Results, savedAt: number}

/** Make one request to the database of this browser, and wait until its transaction is complete */
const request = <T>(mode: IDBTransactionMode, act: (store: IDBObjectStore) => IDBRequest<T>) => new Promise<T>((resolve, reject) => {
  const opening = indexedDB.open(NAME, 1)
  opening.onupgradeneeded = () => opening.result.createObjectStore(NAME)
  opening.onerror = () => reject(opening.error)
  opening.onsuccess = () => {
    const database = opening.result
    try {
      const transaction = database.transaction(NAME, mode)
      const result = act(transaction.objectStore(NAME))
      transaction.oncomplete = () => resolve(result.result)
      transaction.onabort = () => reject(transaction.error)
    }
    catch(error) {
      reject(error)
    }
    database.close() //once the transaction is complete
  }
})

const explain = (error: unknown) => {
  const {message, name} = error as Error
  return name === "QuotaExceededError"
    ? "its storage for this page is full. Free space on the disk of this computer to change that."
    : `it does not let this page store data (${message}). Allow that in the settings of the browser to change it.`
}

let channel: BroadcastChannel | undefined
const getChannel = () => channel ??= new BroadcastChannel(NAME)

/**
 * Store the results in this browser, in place of the ones before
 * @returns whether that worked, and if not, what the user should know
 */
export async function keepResults(results: Results) {
  const savedAt = Date.now()
  const kept: KeptResults = {format: FORMAT, results, savedAt}
  try {
    sessionStorage.setItem(SHOWN, `${savedAt}`)
    await request("readwrite", store => store.put(kept, NAME))
    getChannel().postMessage(savedAt)
    return {isKept: true, notice: ""}
  }
  catch(error) {
    return {isKept: false, notice: `This browser cannot keep these results, because ${explain(error)} They are lost when you reload or close this tab, so download them if you need them.`}
  }
}

/** @returns the results that this browser keeps, if it has some, and what the user should know about them */
export async function loadResults(): Promise<{notice: string, results?: Results}> {
  try {
    const shown = sessionStorage.getItem(SHOWN)
    const kept = await request<KeptResults | undefined>("readonly", store => store.get(NAME))
    if(!kept) {
      sessionStorage.removeItem(SHOWN)
      return {notice: shown ? "The results that this tab showed are not in this browser: it could not store them, another tab removed them, or it deleted the data of this page. Upload the JSON file that you downloaded, or analyze the files again." : ""}
    }
    if(kept.format !== FORMAT) {
      return {notice: "This browser keeps results that another version of this page stored, and this version cannot read them. Analyze the files again, which replaces them, or remove them on the Settings page."}
    }
    sessionStorage.setItem(SHOWN, `${kept.savedAt}`)
    return {
      notice: shown && shown !== `${kept.savedAt}` ? "This tab showed other results before. This browser keeps only the latest ones, which you see here." : "",
      results: kept.results,
    }
  }
  catch(error) {
    return {notice: `This browser cannot keep results for your next visit, because ${explain(error)}`}
  }
}

/** Remove the results from this browser. @returns what the user should know */
export async function removeResults() {
  try {
    await request("readwrite", store => store.delete(NAME))
    sessionStorage.removeItem(SHOWN)
    getChannel().postMessage(null)
    return "The results are removed from this browser. The files that you analyzed are still on the server."
  }
  catch(error) {
    return `This browser could not remove the results, because ${explain(error)}`
  }
}

/**
 * Follow the other tabs while this tab shows the results that the browser keeps
 * @param onChange  gets what happened to these results in the browser
 * @returns         a function that ends this
 */
export function followOtherTabs(onChange: (change: "removed" | "replaced") => void) {
  const follow = ({data}: MessageEvent<number | null>) => {
    if(data === null) sessionStorage.removeItem(SHOWN)
    onChange(data === null ? "removed" : "replaced")
  }
  getChannel().addEventListener("message", follow)
  return () => getChannel().removeEventListener("message", follow)
}
