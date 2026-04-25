/** ESLint: resolve TypeScript sources when imports use .js (NodeNext emit). */
module.exports = {
  root: true,
  env: { node: true, es2022: true },
  parser: '@typescript-eslint/parser',
  parserOptions: {
    ecmaVersion: 'latest',
    sourceType: 'module',
    project: './tsconfig.eslint.json',
    tsconfigRootDir: __dirname,
  },
  plugins: ['import'],
  settings: {
    'import/resolver': {
      typescript: {
        alwaysTryTypes: true,
        project: './tsconfig.eslint.json',
      },
    },
  },
  ignorePatterns: ['dist', 'node_modules', 'prisma/**/*.js'],
  rules: {
    'import/no-unresolved': 'error',
  },
}
