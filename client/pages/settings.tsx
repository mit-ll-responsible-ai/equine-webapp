import dynamic from "next/dynamic"

/** The settings page, drawn only in the browser */
const SettingsPage = dynamic(() => import("@/components/Settings/Settings"), {ssr: false})

export default SettingsPage
