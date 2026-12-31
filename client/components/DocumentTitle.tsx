// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { useEffect } from "react"

import setDocumentTitle from "@/utils/setDocumentTitle"

/** Set the title of the document while the page shows this element */
export default function DocumentTitle({title}: {title: string}) {
  useEffect(() => setDocumentTitle(title))
  return null
}
