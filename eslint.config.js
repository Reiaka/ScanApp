const { defineConfig, globalIgnores } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const globals = require('globals');

module.exports = defineConfig([
  globalIgnores(['dist/*', '.expo/*', 'web-build/*', 'coverage/*']),
  expoConfig,
  {
    rules: {
      // Les apostrophes du français sont sans danger dans <Text>.
      'react/no-unescaped-entities': ['error', { forbid: ['>', '}'] }],
    },
  },
  {
    files: ['**/__tests__/**/*.js', 'jest.setup.js'],
    languageOptions: { globals: globals.jest },
  },
]);
