// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import localFont from "next/font/local"

//version 2.001, from the package @fontsource-variable/atkinson-hyperlegible-next 6.0.1
const typeface = localFont({
  fallback: ["system-ui", "sans-serif"], //for characters outside the file
  src: "../public/fonts/AtkinsonHyperlegibleNext.woff2",
  weight: "200 800",
})

/** Gives the style sheets the name of the typeface */
export default function Typeface() {
  return <style jsx global>{`:root { --typeface: ${typeface.style.fontFamily}; }`}</style>
}
