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

/**
 * Read the address of the page. React 18 does not hydrate a component that calls this hook and sets its own state while it renders
 * @returns the parameters after the # of the address. The browser does not send them to a server, so they work on a static site
 */
export default function useAddress() {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash, () => "")
  return new URLSearchParams(hash.slice(1))
}
