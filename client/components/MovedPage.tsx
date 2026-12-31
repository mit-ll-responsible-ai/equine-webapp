// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { useEffect } from "react"
import { useRouter } from "next/router"

import { ROUTES } from "@/utils/routes"

/** An earlier address of the models page, which opens the page with the parameters of the address */
export default function MovedPage() {
  const { replace } = useRouter()
  useEffect(() => { replace(ROUTES.MODELS + window.location.search + window.location.hash) }, [replace])
  return null
}
