import { defineConfig } from 'orval'

export default defineConfig({
  pet: {
    input: {
      target: '../docs/openapi.json',
    },
    output: {
      mode: 'single',
      target: './src/api/generated/pet.ts',
      schemas: './src/api/generated/model',
      client: 'react-query',
      httpClient: 'fetch',
      prettier: false,
      override: {
        fetch: {
          includeHttpResponseReturnType: false,
        },
        mutator: {
          path: './src/api/mutator.ts',
          name: 'petMutator',
        },
      },
    },
  },
})