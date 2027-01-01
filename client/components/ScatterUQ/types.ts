import { FeatureData, GetPrototypeSupportEmbeddingsQuery } from "@/graphql/generated";
import { InputDataType, SampleType } from "@/redux/inferenceSettings";
import { SAMPLE_CONDITIONS } from "@/utils/determineSampleCondition";

export type Coordinate2DType = {x: number, y: number}
export type WeightedCoordinate2DType = Coordinate2DType & {weight: number}

export type StructuredDimRedOutputType = {
  labels: {
      prototype: WeightedCoordinate2DType;
      trainingExamples: WeightedCoordinate2DType[];
  }[];
  samples: Coordinate2DType[]; // samples are not included in contours so weight doesn't matter
}


//a query for the measurements of an example, whose key names the model or run besides the example
export type FeatureDataQuery = {
  queryKey: [string, object],
  queryFn: () => Promise<FeatureData>,
}

export type ScatterUQDataProps = {
  continuity: number,
  getInferenceSampleImageSrc: (dataIndex: number) => string,
  getInferenceSampleTabularData: (dataIndex: number) => FeatureDataQuery,
  getSupportExampleImageSrc: (dataIndex: number) => string,
  getSupportExampleTabularData: (dataIndex: number) => FeatureDataQuery,
  inDistributionThreshold?: number, //possibly undefined from the model summary page
  inputDataType: InputDataType,
  stress: number,
  sampleConditions?: SAMPLE_CONDITIONS[], //possibly undefined from the model summary page
  prototypeSupportEmbeddings: GetPrototypeSupportEmbeddingsQuery,
  samples?: SampleType[], //possibly undefined from the model summary page
  scree?: number[] | null,
  srho: number,
  structuredEmbeddings: StructuredDimRedOutputType,
  trustworthiness: number,
}