// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import type { Results } from "@/redux/inferenceSettings"

const FORMAT = 1 //another number for each change of the type Results
const NAME = "equine-results" //of the database, its object store and the channel between the tabs
const SHOWN = "resultsSavedAt" //in the session storage: when the results that this tab showed last were stored

type KeptResults = {format: number, results: Results, savedAt: number}
type Model = Pick<Results, "modelName" | "serverUrl">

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
    : `its storage for this page does not work (${message}). Check in the settings of the browser that this page can store data, or restart the browser.`
}

let channel: BroadcastChannel | undefined
/** @returns the channel between the tabs, undefined if the browser does not give the page one */
function getChannel() {
  try {
    return channel ??= new BroadcastChannel(NAME)
  }
  catch {
    return undefined
  }
}

/** @returns when the results that this tab showed last were stored, null if it showed none or the browser blocks the session storage */
function getShown() {
  try {
    return sessionStorage.getItem(SHOWN)
  }
  catch {
    return null
  }
}
function setShown(savedAt: number | null) {
  try {
    if(savedAt === null) sessionStorage.removeItem(SHOWN)
    else sessionStorage.setItem(SHOWN, `${savedAt}`)
  }
  catch {}
}

const getKey = ({modelName, serverUrl}: Model) => [serverUrl, modelName]

/**
 * Store the results in this browser, in place of the ones before
 * @returns whether that worked, and if not, what the user should know
 */
export async function keepResults(results: Results) {
  const savedAt = Date.now()
  const kept: KeptResults = {format: FORMAT, results, savedAt}
  let areOldRemoved = false
  setShown(null)
  try {
    await request("readwrite", store => store.clear())
    areOldRemoved = true
    await request("readwrite", store => {
      store.clear()
      return store.put(kept, getKey(results))
    })
    setShown(savedAt)
    return {isKept: true, notice: ""}
  }
  catch(error) {
    const oldResults = areOldRemoved ? "It does not keep the results of an earlier run either." : "The results of an earlier run can still be in this browser."
    return {isKept: false, notice: `This browser cannot keep these results, because ${explain(error)} They are lost when you reload or close this tab, so download them if you need them. ${oldResults}`}
  }
  finally {
    if(areOldRemoved) getChannel()?.postMessage(savedAt)
  }
}

/** @returns the results that this browser keeps, if it has some, and what the user should know about them */
export async function loadResults(): Promise<{notice: string, results?: Results}> {
  const shown = getShown()
  try {
    const [kept] = await request<KeptResults[]>("readonly", store => store.getAll())
    if(!kept) {
      setShown(null)
      return {notice: shown ? "The results that this tab showed are not in this browser anymore: another tab removed or replaced them, or the browser deleted the data of this page. Upload the JSON file that you downloaded, or analyze the files again." : ""}
    }
    if(kept.format !== FORMAT) {
      return {notice: "This browser keeps results that another version of this page stored, and this version cannot read them. Analyze the files again, which replaces them, or remove them on the Settings page."}
    }
    setShown(kept.savedAt)
    return {
      notice: shown && shown !== `${kept.savedAt}` ? "This tab showed other results before. This browser keeps only the latest ones, which you see here." : "",
      results: kept.results,
    }
  }
  catch(error) {
    return {notice: `This browser cannot keep results for your next visit, because ${explain(error)}`}
  }
}

/**
 * Remove the results from this browser
 * @returns whether that worked, and what the user should know
 */
export async function removeResults() {
  try {
    await request("readwrite", store => store.clear())
    setShown(null)
    getChannel()?.postMessage(null)
    return {isRemoved: true, notice: "The results are removed from this browser. The files that you analyzed are still on the server."}
  }
  catch(error) {
    return {isRemoved: false, notice: `This browser could not remove the results, because ${explain(error)}`}
  }
}

/**
 * Remove the results from this browser if they come from this model
 * @returns whether there were such results
 */
export async function removeResultsOf(model: Model) {
  const count = await request("readwrite", store => {
    const counting = store.count(getKey(model))
    store.delete(getKey(model))
    return counting
  })
  if(count === 0) return false
  setShown(null)
  getChannel()?.postMessage(null)
  return true
}

/**
 * Follow the other tabs while this tab shows the results that the browser keeps
 * @param onChange  gets what happened to these results in the browser
 * @returns         a function that ends this
 */
export function followOtherTabs(onChange: (change: "removed" | "replaced") => void) {
  const follow = ({data}: MessageEvent<number | null>) => {
    if(data === null) setShown(null)
    onChange(data === null ? "removed" : "replaced")
  }
  getChannel()?.addEventListener("message", follow)
  return () => getChannel()?.removeEventListener("message", follow)
}
