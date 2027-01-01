// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT

/**
 * tries to set the value in local storage, which only a browser has
 * @param  {String} key                       key
 * @param  {String | Number | Object} value   value to save
 * @return {Boolean}                          whether the operation was successful
 */
function setLocalStorageItem(key:string, value:string | number | boolean | object) {
  if(typeof window === "undefined") return false
  try { //the value might exceed the local storage capacity
    window.localStorage.setItem(key, typeof value === "object" ? JSON.stringify(value) : String(value))
    return true
  }
  catch(error) {
    console.error(error)
    return false
  }
}

export default setLocalStorageItem
