import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

// eslint-config-next 16 ships flat configs. Loading them through
// `FlatCompat.extends('next/...')` crashes ESLint 9 ("Converting circular
// structure to JSON"), so they are spread in directly.
const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // `({ content: _content, ...meta }) => meta` drops a field on purpose.
      '@typescript-eslint/no-unused-vars': ['warn', { ignoreRestSiblings: true }]
    }
  },
  {
    // The build scripts are CommonJS (`.cjs`), where `require()` is the module system.
    files: ['**/*.cjs'],
    languageOptions: { sourceType: 'commonjs' },
    rules: { '@typescript-eslint/no-require-imports': 'off' }
  },
  globalIgnores([
    '.next/**',
    'out/**',
    'node_modules/**',
    '.content/**',
    '.content.tmp-*/**',
    'next-env.d.ts'
  ])
]);

export default eslintConfig;
