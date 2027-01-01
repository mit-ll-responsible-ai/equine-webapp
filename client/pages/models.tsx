import ModelsPage from "@/components/ModelsPage/ModelsPage"
import ModelSummaryPage from "@/components/ModelsPage/ModelSummaryPage"
import { useRouter } from "next/router"

export default function Page() {
  const { modelName } = useRouter().query
  return modelName && typeof modelName === "string" ? <ModelSummaryPage/> : <ModelsPage/>
}
