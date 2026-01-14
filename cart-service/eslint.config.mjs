import js from "@eslint/js";
import globals from "globals";

export default [
  {
    files: ["**/*.{js,mjs,cjs}"],
    languageOptions: {
      globals: globals.node,
      sourceType: "commonjs"
    },
    rules: {
      "no-unused-vars": [
        "error",
        { "argsIgnorePattern": "^_" }
      ]
    }
  },
  js.configs.recommended
];
