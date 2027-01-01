// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { useEffect, useState } from "react"
import { createPortal } from "react-dom"
import { act } from "react-dom/test-utils"
import * as nextRouter from "next/router"
import RouteAnnouncer from "next/dist/client/route-announcer"
import type Router from "next/dist/shared/lib/router/router"
import { RouterContext } from "next/dist/shared/lib/router-context.shared-runtime"
import { afterEach, vi } from "vitest"

import { render } from "./render"

//the types of Next leave out these two functions
const { createRouter, makePublicRouterInstance } = nextRouter as unknown as {
  createRouter: (...args: ConstructorParameters<typeof Router>) => Router,
  makePublicRouterInstance: (router: Router) => Router,
}

let router: Router | undefined
afterEach(() => { if(router) window.removeEventListener("popstate", router.onPopState) })

/**
 * Render an element at this address with the router and the route announcer of Next, which the links of the app use.
 * A change of the address does not render the element again, only the parts of it that follow the address
 */
export async function renderWithRouter(element: JSX.Element, address: string) {
  vi.stubGlobal("__NEXT_DATA__", {})
  vi.stubGlobal("scrollTo", () => {})
  history.replaceState(null, "", address)
  let update = () => {}
  const newRouter = router = createRouter(location.pathname, {}, address, {
    App: () => null, Component: () => null, initialProps: {}, isFallback: false, pageLoader: {getMiddleware: async () => undefined}, subscription: async () => update(), wrapApp: () => null,
  })

  function Page() {
    const [instance, setInstance] = useState(() => makePublicRouterInstance(newRouter))
    useEffect(() => { update = () => setInstance(makePublicRouterInstance(newRouter)) }, [])
    return <RouterContext.Provider value={instance}>{element}{createPortal(<RouteAnnouncer/>, document.body)}</RouterContext.Provider>
  }
  return render(<Page/>)
}

/** Change the address with a link, with the history or by hand, and wait for the page to follow */
export const goTo = (change: () => void) => act(async () => {
  const arrival = new Promise<void>(resolve => {
    window.addEventListener("hashchange", () => resolve(), {once: true})
    nextRouter.default.events.on("hashChangeComplete", () => resolve())
  })
  change()
  await arrival
  await new Promise(resolve => setTimeout(resolve))
})
