// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
/**
 * @param milliseconds length of time
 * @returns            the time in minutes and seconds, such as "2m 5s", or "5 seconds" below a minute
 */
export default function formatTime(milliseconds: number) {
  const seconds = Math.ceil(milliseconds / 1000)
  if(seconds < 60) {
    return `${seconds} second${seconds===1?"":"s"}`
  }

  return `${Math.floor(seconds/60)}m ${seconds%60}s`
}
