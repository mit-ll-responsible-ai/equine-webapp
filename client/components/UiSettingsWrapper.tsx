import { useAppDispatch } from '@/redux/reduxHooks'

import { useEffect } from 'react'
import useDarkMode from '@/hooks/useDarkMode'
import useOtherTabs from '@/hooks/useOtherTabs'
import getLocalStorageItem from '@/utils/localStorage/getLocalStorageItem'
import LOCAL_STORAGE_KEYS from '@/utils/localStorage/localStorageKeys'
import { setServerUrl } from '@/redux/uiSettings'

export default function UiSettingsWrapper({children}:{children: React.ReactNode}) {
  useOtherTabs()

  //this section is important for grabbing settings from cookies since NextJS uses server side rendering 
  const dispatch = useAppDispatch()
  useEffect(() => {
    const serverUrlCookie = getLocalStorageItem(LOCAL_STORAGE_KEYS.serverUrl, "")
    if(serverUrlCookie) {
      dispatch(setServerUrl(serverUrlCookie))
    }
  },[dispatch])

  const darkMode = useDarkMode()
  useEffect(() => {
    if(darkMode !== undefined) document.documentElement.dataset.bsTheme = darkMode ? "dark" : "light"
  }, [darkMode])

  return (
    <div id="app">
      {children}
    </div>
  )
}