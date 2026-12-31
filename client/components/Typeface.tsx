// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import localFont from "next/font/local"

//version 2.001, from the package @fontsource-variable/atkinson-hyperlegible-next 6.0.1
const typeface = localFont({
  fallback: ["system-ui", "sans-serif"], //for the characters that the file does not have
  src: "../public/fonts/AtkinsonHyperlegibleNext.woff2",
  weight: "200 800",
})

/** Gives the style sheets the name of the typeface, which is part of the app */
export default function Typeface() {
  return <style jsx global>{`:root { --typeface: ${typeface.style.fontFamily}; }`}</style>
}
