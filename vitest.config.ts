import { defineConfig } from 'vitest/config';
//defineConfig გვეხმარება Vitest-ის კონფიგურაციის სწორად დაწერაში.

export default defineConfig({
  //ეს ნიშნავს, რომ ამ ფაილიდან ძირითადი კონფიგურაცია ექსპორტდება.
  test: {
    environment: 'node', //ეს ნიშნავს, რომ ტესტები გაეშვება Node.js გარემოში.
    include: ['tests/**/*.test.ts'], //ეს Vitest-ს ეუბნება, რომ ტესტები მოძებნოს tests საქაღალდეში.
  },
});
