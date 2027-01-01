// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import { QueryClient } from "@tanstack/react-query"

import { GraphqlError } from "./graphqlFetcher"

/** The cache of the server's answers. A query without an answer is sent up to 3 times more, and a refused one is not */
const queryClient = new QueryClient({
  defaultOptions: {queries: {retry: (failureCount, error) => failureCount < 3 && !(error instanceof GraphqlError)}},
})
export default queryClient
