import { existsSync, readFileSync, readdirSync } from "fs"
import ScatterUQDemoDashboard, { DATA_OPTIONS } from '@/components/Dashboard/Demo/ScatterUQDemoDashboard'
import readDemoFile, { DemoFile } from '@/components/Dashboard/Demo/readDemoFile'
import ajvValidate from "@/utils/ajvValidate"

const FOLDER = "demo-data" //the files that make_demo_data.py wrote
const SCHEMA = {type: "object", required: ["name", "description", "modelType", "samples", "classes", "plots", "sampleInputs", "supportInputs"]}

function readFile(fileName: string): DemoFile {
  try {
    const file = JSON.parse(readFileSync(`${FOLDER}/${fileName}`, "utf8"))
    ajvValidate(SCHEMA, file, "")
    readDemoFile(file)
    return file
  }
  catch(error) {
    throw new Error(`client/${FOLDER}/${fileName} is not a file that make_demo_data.py writes now: ${(error as Error).message}. Write it again with the command, or delete it.`)
  }
}

export function getStaticProps() {
  const fileNames = existsSync(FOLDER) ? readdirSync(FOLDER).filter(name => name.endsWith(".json")) : []
  const files = fileNames.sort().map(readFile)
  const names = [...DATA_OPTIONS, ...files].map(({name}) => name)
  const repeated = names.find((name, i) => names.indexOf(name) !== i)
  if(repeated) {
    throw new Error(`Two examples of the demo page are named "${repeated}". Run make_demo_data.py again with another --name, or delete one of the files in client/${FOLDER}.`)
  }
  return { props: { files } }
}

export default function DemoPage({ files }: { files: DemoFile[] }) {
  return <ScatterUQDemoDashboard files={files}/>
}
