import nextCoreWebVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';

/** @type {import('eslint').Linter.Config[]} */
const eslintConfig = [
  {
    // .agents/skills: vendored agent skills (their own helper scripts), not app code.
    ignores: ['.next/**', 'node_modules/**', 'next-env.d.ts', 'coverage/**', '.agents/**'],
  },
  ...nextCoreWebVitals,
  ...nextTypescript,
  {
    // shadcn/ui-generated vendor code — treat as third-party. We don't
    // hand-edit these files, so disable rules that fight their shipped patterns.
    files: ['src/components/ui/**/*.{ts,tsx}', 'src/hooks/use-mobile.ts'],
    rules: {
      'react-hooks/set-state-in-effect': 'off',
    },
  },
];

export default eslintConfig;
