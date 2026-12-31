// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import React, { useEffect, useState } from "react"

import formatTime from "@/utils/formatTime"

//The time since this component came on the page
export default function ElapsedTime() {
  const [start] = useState<number>(Date.now)
  const [now, setNow] = useState<number>(start)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  return <>{formatTime(now - start)}</>
}
