// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import React, { useEffect, useState } from "react"

import formatTime from "@/utils/formatTime"

//The time since start, a time in milliseconds
export default function ElapsedTime({start}: {start: number}) {
  const [now, setNow] = useState<number>(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  return <>{formatTime(now - start)}</>
}
