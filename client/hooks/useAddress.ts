// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { useSyncExternalStore } from "react"
import Router from "next/router"

const subscribe = (onChange: () => void) => {
  window.addEventListener("hashchange", onChange) //the user went back, or changed the address
  Router.events.on("hashChangeComplete", onChange) //the user followed a link
  return () => {
    window.removeEventListener("hashchange", onChange)
    Router.events.off("hashChangeComplete", onChange)
  }
}

/** @returns the parameters after the # of the address. The component renders again when they change */
export default function useAddress() {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash, () => "")
  return new URLSearchParams(hash.slice(1))
}
