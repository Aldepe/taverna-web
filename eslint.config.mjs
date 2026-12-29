import eslint from '@eslint/js';
import angular from 'angular-eslint';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

/** Which imports are not allowed, and why. */
const forbid = (regex, message) => ({
  'no-restricted-imports': ['error', { patterns: [{ regex, message }] }],
});

export default defineConfig([
  globalIgnores(['dist/', '.angular/', 'src/app/core/api/', 'playwright-report/', 'test-results/']),
  {
    files: ['**/*.ts'],
    extends: [
      eslint.configs.recommended,
      tseslint.configs.recommendedTypeChecked,
      tseslint.configs.stylisticTypeChecked,
      angular.configs.tsRecommended,
    ],
    languageOptions: {
      parserOptions: {
        projectService: true,
      },
    },
    processor: angular.processInlineTemplates,
    rules: {
      '@angular-eslint/component-selector': [
        'error',
        { type: 'element', prefix: 'app', style: 'kebab-case' },
      ],
      '@angular-eslint/directive-selector': [
        'error',
        { type: 'attribute', prefix: 'app', style: 'camelCase' },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'ClassDeclaration:has(> Decorator[expression.callee.name="Component"]) CallExpression[callee.name="inject"][arguments.0.name="Api"]',
          message:
            'A component does not talk to the server. A service does, and the component shows it.',
        },
      ],
    },
  },
  {
    files: ['src/app/features/*/*.ts'],
    rules: forbid(
      '^\\.\\./(?!\\.\\./)',
      'A feature does not use another one. What they share goes in core or shared.',
    ),
  },
  {
    files: ['src/app/core/**/*.ts', 'src/app/shared/**/*.ts'],
    rules: forbid('/features/', 'Core and shared do not know the features.'),
  },
  {
    files: ['**/*.html'],
    extends: [angular.configs.templateRecommended, angular.configs.templateAccessibility],
  },
]);
