import { useMutation, useQuery, UseMutationOptions, UseQueryOptions } from '@tanstack/react-query';
import { fetcher } from '../utils/graphqlFetcher';
export type Maybe<T> = T | null;
export type InputMaybe<T> = Maybe<T>;
export type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type MakeOptional<T, K extends keyof T> = Omit<T, K> & { [SubKey in K]?: Maybe<T[SubKey]> };
export type MakeMaybe<T, K extends keyof T> = Omit<T, K> & { [SubKey in K]: Maybe<T[SubKey]> };
export type MakeEmpty<T extends { [key: string]: unknown }, K extends keyof T> = { [_ in K]?: never };
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
/** All built-in and custom scalars, mapped to their actual values */
export type Scalars = {
  ID: { input: string; output: string; }
  String: { input: string; output: string; }
  Boolean: { input: boolean; output: boolean; }
  Int: { input: number; output: number; }
  Float: { input: number; output: number; }
  Upload: { input: File; output: File; }
};

export type DimensionalityReductionOutput = {
  __typename?: 'DimensionalityReductionOutput';
  continuity: Scalars['Float']['output'];
  embeddings: Array<Array<Scalars['Float']['output']>>;
  scree?: Maybe<Array<Scalars['Float']['output']>>;
  srho: Scalars['Float']['output'];
  stress: Scalars['Float']['output'];
  trustworthiness: Scalars['Float']['output'];
};

export type Encoder = {
  __typename?: 'Encoder';
  inputTypes: Array<InputType>;
  name: Scalars['String']['output'];
  title: Scalars['String']['output'];
};

export type FeatureData = {
  __typename?: 'FeatureData';
  columnHeaders: Array<Scalars['String']['output']>;
  featureData: Array<Scalars['Float']['output']>;
};

export type InputData = {
  __typename?: 'InputData';
  dataIndex: Scalars['Int']['output'];
  file?: Maybe<Scalars['String']['output']>;
};

export enum InputType {
  Picture = 'picture',
  Sound = 'sound',
  Table = 'table',
  Video = 'video'
}

export type LabelExamplesType = {
  __typename?: 'LabelExamplesType';
  label: Scalars['String']['output'];
  numExamples: Scalars['Int']['output'];
};

export type LabelPoints = {
  __typename?: 'LabelPoints';
  label: Scalars['String']['output'];
  prototype: Array<Scalars['Float']['output']>;
  trainingExamples: Array<Sample>;
};

export type MediaDescription = {
  __typename?: 'MediaDescription';
  classes: Array<LabelExamplesType>;
  numOtherFiles: Scalars['Int']['output'];
};

export type ModelSummaryType = {
  __typename?: 'ModelSummaryType';
  dateTrained: Scalars['String']['output'];
  inputType?: Maybe<InputType>;
  lastModified: Scalars['Float']['output'];
  modelType: Scalars['String']['output'];
  numTrainExamples: Array<LabelExamplesType>;
};

export type Models = {
  __typename?: 'Models';
  lastModified: Scalars['Float']['output'];
  name: Scalars['String']['output'];
};

export type Mutation = {
  __typename?: 'Mutation';
  runInference: RunPipelineResult;
  startTraining: StartTrainingResult;
  testModel: TestModelResult;
  uploadEncoder: UploadEncoderResult;
  uploadFile?: Maybe<UploadFileResult>;
  uploadModel?: Maybe<UploadModelResult>;
};


export type MutationRunInferenceArgs = {
  modelName: Scalars['String']['input'];
  sampleFilenames: Array<InputMaybe<Scalars['String']['input']>>;
};


export type MutationStartTrainingArgs = {
  activation?: Scalars['String']['input'];
  embOutDim?: Scalars['Int']['input'];
  encoder?: InputMaybe<Scalars['String']['input']>;
  episodes?: InputMaybe<Scalars['Int']['input']>;
  hiddenSizes?: Array<Scalars['Int']['input']>;
  inputType?: InputType;
  newModelName: Scalars['String']['input'];
  replace?: Scalars['Boolean']['input'];
  sampleFilenames: Array<Scalars['String']['input']>;
  supportSize?: InputMaybe<Scalars['Int']['input']>;
  trainModelType: Scalars['String']['input'];
};


export type MutationTestModelArgs = {
  filenames: Array<Scalars['String']['input']>;
  modelName: Scalars['String']['input'];
};


export type MutationUploadEncoderArgs = {
  files: Array<Scalars['Upload']['input']>;
  name: Scalars['String']['input'];
};


export type MutationUploadFileArgs = {
  file: Scalars['Upload']['input'];
};


export type MutationUploadModelArgs = {
  modelFile: Scalars['Upload']['input'];
  replace?: Scalars['Boolean']['input'];
};

export type PredictiveConfidence = {
  __typename?: 'PredictiveConfidence';
  confidence: Scalars['Float']['output'];
  label: Scalars['String']['output'];
};

export type Query = {
  __typename?: 'Query';
  describeMedia: MediaDescription;
  dimensionalityReduction: DimensionalityReductionOutput;
  encoders: Array<Encoder>;
  getPrototypeSupportEmbeddings: Array<LabelPoints>;
  modelSummary?: Maybe<ModelSummaryType>;
  models: Array<Models>;
  renderInferenceFeatureData: FeatureData;
  renderSupportFeatureData: FeatureData;
};


export type QueryDescribeMediaArgs = {
  filenames: Array<Scalars['String']['input']>;
  inputType: InputType;
};


export type QueryDimensionalityReductionArgs = {
  data: Array<Array<Scalars['Float']['input']>>;
  method: Scalars['String']['input'];
  nNeighbors: Scalars['Int']['input'];
  random_state?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryGetPrototypeSupportEmbeddingsArgs = {
  modelName: Scalars['String']['input'];
};


export type QueryModelSummaryArgs = {
  modelName: Scalars['String']['input'];
};


export type QueryRenderInferenceFeatureDataArgs = {
  dataIndex: Scalars['Int']['input'];
  modelName: Scalars['String']['input'];
  runId: Scalars['Int']['input'];
};


export type QueryRenderSupportFeatureDataArgs = {
  dataIndex: Scalars['Int']['input'];
  modelName: Scalars['String']['input'];
};

export type RunPipelineResult = {
  __typename?: 'RunPipelineResult';
  runId: Scalars['Int']['output'];
  samples: Array<Sample>;
  version: Scalars['String']['output'];
};

export type Sample = {
  __typename?: 'Sample';
  coordinates: Array<Scalars['Float']['output']>;
  inputData: InputData;
  labels: Array<PredictiveConfidence>;
  ood: Scalars['Float']['output'];
};

export type StartTrainingResult = {
  __typename?: 'StartTrainingResult';
  success: Scalars['Boolean']['output'];
  warnings: Array<Scalars['String']['output']>;
};

export type TestModelResult = {
  __typename?: 'TestModelResult';
  brierScore: Scalars['Float']['output'];
  brierSkillScore: Scalars['Float']['output'];
  confusionMatrix: Array<Array<Scalars['Int']['output']>>;
  expectedCalibrationError: Scalars['Float']['output'];
  numTestExamples: Array<LabelExamplesType>;
  runId: Scalars['Int']['output'];
  samples: Array<TestedSample>;
};

export type TestedSample = {
  __typename?: 'TestedSample';
  confidence: Scalars['Float']['output'];
  inputData: InputData;
  ood: Scalars['Float']['output'];
  predictedLabel: Scalars['String']['output'];
  trueLabel: Scalars['String']['output'];
};

export type UploadEncoderResult = {
  __typename?: 'UploadEncoderResult';
  inputTypes: Array<InputType>;
};

export type UploadFileResult = {
  __typename?: 'UploadFileResult';
  success: Scalars['Boolean']['output'];
};

export type UploadModelResult = {
  __typename?: 'UploadModelResult';
  success: Scalars['Boolean']['output'];
};

export type RunInferenceMutationVariables = Exact<{
  modelName: Scalars['String']['input'];
  sampleFilenames: Array<InputMaybe<Scalars['String']['input']>> | InputMaybe<Scalars['String']['input']>;
}>;


export type RunInferenceMutation = { __typename?: 'Mutation', runInference: { __typename?: 'RunPipelineResult', runId: number, version: string, samples: Array<{ __typename?: 'Sample', coordinates: Array<number>, ood: number, inputData: { __typename?: 'InputData', file?: string | null, dataIndex: number }, labels: Array<{ __typename?: 'PredictiveConfidence', label: string, confidence: number }> }> } };

export type TestModelMutationVariables = Exact<{
  modelName: Scalars['String']['input'];
  filenames: Array<Scalars['String']['input']> | Scalars['String']['input'];
}>;


export type TestModelMutation = { __typename?: 'Mutation', testModel: { __typename?: 'TestModelResult', brierScore: number, brierSkillScore: number, confusionMatrix: Array<Array<number>>, expectedCalibrationError: number, runId: number, numTestExamples: Array<{ __typename?: 'LabelExamplesType', label: string, numExamples: number }>, samples: Array<{ __typename?: 'TestedSample', confidence: number, ood: number, predictedLabel: string, trueLabel: string, inputData: { __typename?: 'InputData', dataIndex: number, file?: string | null } }> } };

export type StartTrainingMutationVariables = Exact<{
  activation: Scalars['String']['input'];
  encoder?: InputMaybe<Scalars['String']['input']>;
  episodes?: InputMaybe<Scalars['Int']['input']>;
  hiddenSizes: Array<Scalars['Int']['input']> | Scalars['Int']['input'];
  inputType: InputType;
  newModelName: Scalars['String']['input'];
  sampleFilenames: Array<Scalars['String']['input']> | Scalars['String']['input'];
  trainModelType: Scalars['String']['input'];
  embOutDim?: InputMaybe<Scalars['Int']['input']>;
  supportSize?: InputMaybe<Scalars['Int']['input']>;
  replace: Scalars['Boolean']['input'];
}>;


export type StartTrainingMutation = { __typename?: 'Mutation', startTraining: { __typename?: 'StartTrainingResult', success: boolean, warnings: Array<string> } };

export type UploadEncoderMutationVariables = Exact<{
  name: Scalars['String']['input'];
  files: Array<Scalars['Upload']['input']> | Scalars['Upload']['input'];
}>;


export type UploadEncoderMutation = { __typename?: 'Mutation', uploadEncoder: { __typename?: 'UploadEncoderResult', inputTypes: Array<InputType> } };

export type UploadModelMutationVariables = Exact<{
  modelFile: Scalars['Upload']['input'];
  replace: Scalars['Boolean']['input'];
}>;


export type UploadModelMutation = { __typename?: 'Mutation', uploadModel?: { __typename?: 'UploadModelResult', success: boolean } | null };

export type UploadSampleFileMutationVariables = Exact<{
  file: Scalars['Upload']['input'];
}>;


export type UploadSampleFileMutation = { __typename?: 'Mutation', uploadFile?: { __typename?: 'UploadFileResult', success: boolean } | null };

export type DescribeMediaQueryVariables = Exact<{
  filenames: Array<Scalars['String']['input']> | Scalars['String']['input'];
  inputType: InputType;
}>;


export type DescribeMediaQuery = { __typename?: 'Query', describeMedia: { __typename?: 'MediaDescription', numOtherFiles: number, classes: Array<{ __typename?: 'LabelExamplesType', label: string, numExamples: number }> } };

export type DimensionalityReductionQueryVariables = Exact<{
  method: Scalars['String']['input'];
  data: Array<Array<Scalars['Float']['input']> | Scalars['Float']['input']> | Array<Scalars['Float']['input']> | Scalars['Float']['input'];
  nNeighbors: Scalars['Int']['input'];
}>;


export type DimensionalityReductionQuery = { __typename?: 'Query', dimensionalityReduction: { __typename?: 'DimensionalityReductionOutput', continuity: number, embeddings: Array<Array<number>>, stress: number, scree?: Array<number> | null, srho: number, trustworthiness: number } };

export type EncodersQueryVariables = Exact<{ [key: string]: never; }>;


export type EncodersQuery = { __typename?: 'Query', encoders: Array<{ __typename?: 'Encoder', inputTypes: Array<InputType>, name: string, title: string }> };

export type GetPrototypeSupportEmbeddingsQueryVariables = Exact<{
  modelName: Scalars['String']['input'];
}>;


export type GetPrototypeSupportEmbeddingsQuery = { __typename?: 'Query', getPrototypeSupportEmbeddings: Array<{ __typename?: 'LabelPoints', label: string, prototype: Array<number>, trainingExamples: Array<{ __typename?: 'Sample', coordinates: Array<number>, ood: number, inputData: { __typename?: 'InputData', file?: string | null, dataIndex: number }, labels: Array<{ __typename?: 'PredictiveConfidence', label: string, confidence: number }> }> }> };

export type ModelSummaryQueryVariables = Exact<{
  modelName: Scalars['String']['input'];
}>;


export type ModelSummaryQuery = { __typename?: 'Query', modelSummary?: { __typename?: 'ModelSummaryType', dateTrained: string, inputType?: InputType | null, lastModified: number, modelType: string, numTrainExamples: Array<{ __typename?: 'LabelExamplesType', label: string, numExamples: number }> } | null };

export type ModelsQueryVariables = Exact<{ [key: string]: never; }>;


export type ModelsQuery = { __typename?: 'Query', models: Array<{ __typename?: 'Models', lastModified: number, name: string }> };

export type RenderInferenceFeatureDataQueryVariables = Exact<{
  runId: Scalars['Int']['input'];
  modelName: Scalars['String']['input'];
  dataIndex: Scalars['Int']['input'];
}>;


export type RenderInferenceFeatureDataQuery = { __typename?: 'Query', renderInferenceFeatureData: { __typename?: 'FeatureData', featureData: Array<number>, columnHeaders: Array<string> } };

export type RenderSupportFeatureDataQueryVariables = Exact<{
  modelName: Scalars['String']['input'];
  dataIndex: Scalars['Int']['input'];
}>;


export type RenderSupportFeatureDataQuery = { __typename?: 'Query', renderSupportFeatureData: { __typename?: 'FeatureData', featureData: Array<number>, columnHeaders: Array<string> } };


export const RunInferenceDocument = `
    mutation RunInference($modelName: String!, $sampleFilenames: [String]!) {
  runInference(modelName: $modelName, sampleFilenames: $sampleFilenames) {
    runId
    samples {
      coordinates
      inputData {
        file
        dataIndex
      }
      labels {
        label
        confidence
      }
      ood
    }
    version
  }
}
    `;
export const useRunInferenceMutation = <
      TError = unknown,
      TContext = unknown
    >(options?: UseMutationOptions<RunInferenceMutation, TError, RunInferenceMutationVariables, TContext>) =>
    useMutation<RunInferenceMutation, TError, RunInferenceMutationVariables, TContext>(
      ['RunInference'],
      (variables?: RunInferenceMutationVariables) => fetcher<RunInferenceMutation, RunInferenceMutationVariables>(RunInferenceDocument, variables)(),
      options
    );
export const TestModelDocument = `
    mutation TestModel($modelName: String!, $filenames: [String!]!) {
  testModel(modelName: $modelName, filenames: $filenames) {
    brierScore
    brierSkillScore
    confusionMatrix
    expectedCalibrationError
    numTestExamples {
      label
      numExamples
    }
    runId
    samples {
      confidence
      inputData {
        dataIndex
        file
      }
      ood
      predictedLabel
      trueLabel
    }
  }
}
    `;
export const useTestModelMutation = <
      TError = unknown,
      TContext = unknown
    >(options?: UseMutationOptions<TestModelMutation, TError, TestModelMutationVariables, TContext>) =>
    useMutation<TestModelMutation, TError, TestModelMutationVariables, TContext>(
      ['TestModel'],
      (variables?: TestModelMutationVariables) => fetcher<TestModelMutation, TestModelMutationVariables>(TestModelDocument, variables)(),
      options
    );
export const StartTrainingDocument = `
    mutation StartTraining($activation: String!, $encoder: String, $episodes: Int, $hiddenSizes: [Int!]!, $inputType: InputType!, $newModelName: String!, $sampleFilenames: [String!]!, $trainModelType: String!, $embOutDim: Int, $supportSize: Int, $replace: Boolean!) {
  startTraining(
    activation: $activation
    encoder: $encoder
    episodes: $episodes
    hiddenSizes: $hiddenSizes
    inputType: $inputType
    newModelName: $newModelName
    sampleFilenames: $sampleFilenames
    trainModelType: $trainModelType
    embOutDim: $embOutDim
    supportSize: $supportSize
    replace: $replace
  ) {
    success
    warnings
  }
}
    `;
export const useStartTrainingMutation = <
      TError = unknown,
      TContext = unknown
    >(options?: UseMutationOptions<StartTrainingMutation, TError, StartTrainingMutationVariables, TContext>) =>
    useMutation<StartTrainingMutation, TError, StartTrainingMutationVariables, TContext>(
      ['StartTraining'],
      (variables?: StartTrainingMutationVariables) => fetcher<StartTrainingMutation, StartTrainingMutationVariables>(StartTrainingDocument, variables)(),
      options
    );
export const UploadEncoderDocument = `
    mutation UploadEncoder($name: String!, $files: [Upload!]!) {
  uploadEncoder(name: $name, files: $files) {
    inputTypes
  }
}
    `;
export const useUploadEncoderMutation = <
      TError = unknown,
      TContext = unknown
    >(options?: UseMutationOptions<UploadEncoderMutation, TError, UploadEncoderMutationVariables, TContext>) =>
    useMutation<UploadEncoderMutation, TError, UploadEncoderMutationVariables, TContext>(
      ['UploadEncoder'],
      (variables?: UploadEncoderMutationVariables) => fetcher<UploadEncoderMutation, UploadEncoderMutationVariables>(UploadEncoderDocument, variables)(),
      options
    );
export const UploadModelDocument = `
    mutation UploadModel($modelFile: Upload!, $replace: Boolean!) {
  uploadModel(modelFile: $modelFile, replace: $replace) {
    success
  }
}
    `;
export const useUploadModelMutation = <
      TError = unknown,
      TContext = unknown
    >(options?: UseMutationOptions<UploadModelMutation, TError, UploadModelMutationVariables, TContext>) =>
    useMutation<UploadModelMutation, TError, UploadModelMutationVariables, TContext>(
      ['UploadModel'],
      (variables?: UploadModelMutationVariables) => fetcher<UploadModelMutation, UploadModelMutationVariables>(UploadModelDocument, variables)(),
      options
    );
export const UploadSampleFileDocument = `
    mutation UploadSampleFile($file: Upload!) {
  uploadFile(file: $file) {
    success
  }
}
    `;
export const useUploadSampleFileMutation = <
      TError = unknown,
      TContext = unknown
    >(options?: UseMutationOptions<UploadSampleFileMutation, TError, UploadSampleFileMutationVariables, TContext>) =>
    useMutation<UploadSampleFileMutation, TError, UploadSampleFileMutationVariables, TContext>(
      ['UploadSampleFile'],
      (variables?: UploadSampleFileMutationVariables) => fetcher<UploadSampleFileMutation, UploadSampleFileMutationVariables>(UploadSampleFileDocument, variables)(),
      options
    );
export const DescribeMediaDocument = `
    query DescribeMedia($filenames: [String!]!, $inputType: InputType!) {
  describeMedia(filenames: $filenames, inputType: $inputType) {
    classes {
      label
      numExamples
    }
    numOtherFiles
  }
}
    `;
export const useDescribeMediaQuery = <
      TData = DescribeMediaQuery,
      TError = unknown
    >(
      variables: DescribeMediaQueryVariables,
      options?: UseQueryOptions<DescribeMediaQuery, TError, TData>
    ) =>
    useQuery<DescribeMediaQuery, TError, TData>(
      ['DescribeMedia', variables],
      fetcher<DescribeMediaQuery, DescribeMediaQueryVariables>(DescribeMediaDocument, variables),
      options
    );
export const DimensionalityReductionDocument = `
    query DimensionalityReduction($method: String!, $data: [[Float!]!]!, $nNeighbors: Int!) {
  dimensionalityReduction(method: $method, data: $data, nNeighbors: $nNeighbors) {
    continuity
    embeddings
    stress
    scree
    srho
    trustworthiness
  }
}
    `;
export const useDimensionalityReductionQuery = <
      TData = DimensionalityReductionQuery,
      TError = unknown
    >(
      variables: DimensionalityReductionQueryVariables,
      options?: UseQueryOptions<DimensionalityReductionQuery, TError, TData>
    ) =>
    useQuery<DimensionalityReductionQuery, TError, TData>(
      ['DimensionalityReduction', variables],
      fetcher<DimensionalityReductionQuery, DimensionalityReductionQueryVariables>(DimensionalityReductionDocument, variables),
      options
    );
export const EncodersDocument = `
    query Encoders {
  encoders {
    inputTypes
    name
    title
  }
}
    `;
export const useEncodersQuery = <
      TData = EncodersQuery,
      TError = unknown
    >(
      variables?: EncodersQueryVariables,
      options?: UseQueryOptions<EncodersQuery, TError, TData>
    ) =>
    useQuery<EncodersQuery, TError, TData>(
      variables === undefined ? ['Encoders'] : ['Encoders', variables],
      fetcher<EncodersQuery, EncodersQueryVariables>(EncodersDocument, variables),
      options
    );
export const GetPrototypeSupportEmbeddingsDocument = `
    query GetPrototypeSupportEmbeddings($modelName: String!) {
  getPrototypeSupportEmbeddings(modelName: $modelName) {
    label
    prototype
    trainingExamples {
      coordinates
      inputData {
        file
        dataIndex
      }
      labels {
        label
        confidence
      }
      ood
    }
  }
}
    `;
export const useGetPrototypeSupportEmbeddingsQuery = <
      TData = GetPrototypeSupportEmbeddingsQuery,
      TError = unknown
    >(
      variables: GetPrototypeSupportEmbeddingsQueryVariables,
      options?: UseQueryOptions<GetPrototypeSupportEmbeddingsQuery, TError, TData>
    ) =>
    useQuery<GetPrototypeSupportEmbeddingsQuery, TError, TData>(
      ['GetPrototypeSupportEmbeddings', variables],
      fetcher<GetPrototypeSupportEmbeddingsQuery, GetPrototypeSupportEmbeddingsQueryVariables>(GetPrototypeSupportEmbeddingsDocument, variables),
      options
    );
export const ModelSummaryDocument = `
    query ModelSummary($modelName: String!) {
  modelSummary(modelName: $modelName) {
    dateTrained
    inputType
    lastModified
    modelType
    numTrainExamples {
      label
      numExamples
    }
  }
}
    `;
export const useModelSummaryQuery = <
      TData = ModelSummaryQuery,
      TError = unknown
    >(
      variables: ModelSummaryQueryVariables,
      options?: UseQueryOptions<ModelSummaryQuery, TError, TData>
    ) =>
    useQuery<ModelSummaryQuery, TError, TData>(
      ['ModelSummary', variables],
      fetcher<ModelSummaryQuery, ModelSummaryQueryVariables>(ModelSummaryDocument, variables),
      options
    );
export const ModelsDocument = `
    query Models {
  models {
    lastModified
    name
  }
}
    `;
export const useModelsQuery = <
      TData = ModelsQuery,
      TError = unknown
    >(
      variables?: ModelsQueryVariables,
      options?: UseQueryOptions<ModelsQuery, TError, TData>
    ) =>
    useQuery<ModelsQuery, TError, TData>(
      variables === undefined ? ['Models'] : ['Models', variables],
      fetcher<ModelsQuery, ModelsQueryVariables>(ModelsDocument, variables),
      options
    );
export const RenderInferenceFeatureDataDocument = `
    query RenderInferenceFeatureData($runId: Int!, $modelName: String!, $dataIndex: Int!) {
  renderInferenceFeatureData(
    runId: $runId
    modelName: $modelName
    dataIndex: $dataIndex
  ) {
    featureData
    columnHeaders
  }
}
    `;
export const useRenderInferenceFeatureDataQuery = <
      TData = RenderInferenceFeatureDataQuery,
      TError = unknown
    >(
      variables: RenderInferenceFeatureDataQueryVariables,
      options?: UseQueryOptions<RenderInferenceFeatureDataQuery, TError, TData>
    ) =>
    useQuery<RenderInferenceFeatureDataQuery, TError, TData>(
      ['RenderInferenceFeatureData', variables],
      fetcher<RenderInferenceFeatureDataQuery, RenderInferenceFeatureDataQueryVariables>(RenderInferenceFeatureDataDocument, variables),
      options
    );
export const RenderSupportFeatureDataDocument = `
    query RenderSupportFeatureData($modelName: String!, $dataIndex: Int!) {
  renderSupportFeatureData(modelName: $modelName, dataIndex: $dataIndex) {
    featureData
    columnHeaders
  }
}
    `;
export const useRenderSupportFeatureDataQuery = <
      TData = RenderSupportFeatureDataQuery,
      TError = unknown
    >(
      variables: RenderSupportFeatureDataQueryVariables,
      options?: UseQueryOptions<RenderSupportFeatureDataQuery, TError, TData>
    ) =>
    useQuery<RenderSupportFeatureDataQuery, TError, TData>(
      ['RenderSupportFeatureData', variables],
      fetcher<RenderSupportFeatureDataQuery, RenderSupportFeatureDataQueryVariables>(RenderSupportFeatureDataDocument, variables),
      options
    );
export { fetcher }