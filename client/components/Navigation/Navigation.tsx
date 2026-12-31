// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import React, { useEffect, useState } from "react"
import Link from "next/link"
import Router, { useRouter } from "next/router"
import Container from "react-bootstrap/Container"
import Navbar from "react-bootstrap/Navbar"

import useDarkMode from "@/hooks/useDarkMode"
import { useAppDispatch } from "@/redux/reduxHooks"
import { setTheme } from "@/redux/uiSettings"
import { ROUTES } from "@/utils/routes"

import styles from "./Navigation.module.scss"

const PAGES = [
  ["Home", ROUTES.LANDING],
  ["Dashboard", ROUTES.DASHBOARD],
  ["Models", ROUTES.MODELS],
  ["Training", ROUTES.TRAINING],
  ["Demo", ROUTES.DEMO],
  ["Settings", ROUTES.SETTINGS],
]

/** The top of each page: a link to the element with the id "content", and links to the pages */
export default function Navigation() {
  const dispatch = useAppDispatch()
  const darkMode = useDarkMode()
  const { asPath, pathname } = useRouter()
  const [isOpen, setIsOpen] = useState<boolean>(false) //whether a narrow window shows the links

  const address = asPath.split("#")[0]
  useEffect(() => { document.getElementById("app")!.scrollTop = 0 }, [address])

  //close the menu when a link opens another page
  useEffect(() => {
    const close = () => setIsOpen(false)
    Router.events.on("routeChangeStart", close)
    return () => Router.events.off("routeChangeStart", close)
  }, [])

  const focusContent = () => document.getElementById("content")!.focus()

  return (
    <header>
      <a className={`visually-hidden-focusable ${styles.skipLink}`} href="#content" onClick={e => {
        e.preventDefault() //keep the address, also the part after the #
        focusContent()
      }}>Skip to the content</a>

      <Navbar aria-label="Main" className={styles.navigation} expand="lg" expanded={isOpen} onToggle={setIsOpen}>
        <Container fluid>
          <Link className={`navbar-brand ${styles.brand}`} href={ROUTES.LANDING}>EQUI(NE)²</Link>
          <Navbar.Toggle aria-controls="navigation" aria-expanded={isOpen} label="Menu">Menu</Navbar.Toggle>

          <Navbar.Collapse id="navigation">
            <ul className="navbar-nav me-auto">
              {PAGES.map(([name, href]) => (
                <li key={name}>
                  <Link aria-current={href === pathname ? "page" : undefined} className="nav-link" href={href} onClick={() => {
                    if(!isOpen) return
                    setIsOpen(false)
                    focusContent()
                  }}>{name}</Link>
                </li>
              ))}
              <li>
                <a className="nav-link" href="https://github.com/mit-ll-responsible-ai/equine-webapp" rel="noreferrer" target="_blank">GitHub<span className="visually-hidden"> (opens a new tab)</span></a>
              </li>
            </ul>
            <button className="btn btn-sm btn-outline-secondary" onClick={() => dispatch(setTheme(darkMode ? "light" : "dark"))} type="button">
              <span className={styles.inLight}>Dark colors</span><span className={styles.inDark}>Light colors</span>
            </button>
          </Navbar.Collapse>
        </Container>
      </Navbar>
    </header>
  )
}
