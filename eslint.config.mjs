import js from '@eslint/js'; //ეს არის ESLint-ის სტანდარტული JavaScript წესები.
import tseslint from 'typescript-eslint';
import eslintConfigPrettier from 'eslint-config-prettier';

export default tseslint.config(
  //აქ იწყება ESLint-ის კონფიგურაცია.
  {
    ignores: ['dist/**', 'node_modules/**', 'coverage/**'], //"ეს საქაღალდეები საერთოდ არ შემიმოწმო."
  },
  js.configs.recommended, //ESLint-ის ოფიციალური რეკომენდებული წესები.
  ...tseslint.configs.recommended, //ეს უკვე TypeScript-ის ოფიციალური წესებია.
  eslintConfigPrettier, //Prettier + ESLint-ის მეგობრობა,რომ ერთმანეთს არ შეეწინააღმდეგონ.
  {
    rules: {
      //აქ უკვე შენ წერ,შენს საკუთარ წესებს.
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
);
