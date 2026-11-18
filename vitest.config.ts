import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // SolidCraft keeps its own GitHub bot tests; they are not part of the app.
    // `tmp-*` files are throwaway performance experiments, not part of CI.
    include: ['tests/**/*.test.{ts,tsx}', '!tests/tmp-*'],
    environment: 'node',
    // Boolean/CSG geometry checks build real meshes. Some parts take 20-30 s
    // cold (and slower while other tests share the CPU), so the 5 s default
    // would report a timeout instead of a real assertion failure.
    testTimeout: 60000,
  },
})
