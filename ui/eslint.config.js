import jsdoc from "eslint-plugin-jsdoc";
import reactHooks from "eslint-plugin-react-hooks";
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";

/** A function at the top of a file, declared or held by a constant. */
const looseFunction = ":matches(Program, Program > ExportNamedDeclaration) > ";
const heldFunction =
  "VariableDeclaration > VariableDeclarator:has(> :matches(ArrowFunctionExpression, FunctionExpression))";

/** The rule of owners (CLAUDE.md): functions have a class; components and hooks are the exception. */
const owners = (allowed, message) => [
  "error",
  { selector: `${looseFunction}FunctionDeclaration${allowed}`, message },
  { selector: `${looseFunction}${heldFunction}`, message },
];

export default defineConfig(
  globalIgnores(["dist"]),
  {
    files: ["src/**/*.{ts,tsx}", "tests/**/*.ts"],
    extends: [tseslint.configs.strictTypeChecked, reactHooks.configs.flat.recommended],
    plugins: { jsdoc },
    languageOptions: { parserOptions: { projectService: true } },
    linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: "error" },
    rules: {
      "@typescript-eslint/switch-exhaustiveness-check": "error",
      // The rule of owners asks for classes that hold static methods only.
      "@typescript-eslint/no-extraneous-class": "off",
      "@typescript-eslint/consistent-type-assertions": ["error", { assertionStyle: "never" }],
      "no-restricted-syntax": owners("", "Give this function a class that owns it."),
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "jsdoc/require-jsdoc": [
        "error",
        {
          publicOnly: true,
          require: { ClassDeclaration: true, FunctionDeclaration: true, MethodDefinition: true },
          contexts: ["TSInterfaceDeclaration", "TSTypeAliasDeclaration"],
        },
      ],
    },
  },
  {
    files: ["src/components/**/*.tsx"],
    rules: {
      "no-restricted-syntax": owners("[id.name!=/^[A-Z]/]", "A component file holds components: move this to a class."),
      "react-hooks/exhaustive-deps": "error",
      "max-lines": ["error", { max: 200, skipBlankLines: true, skipComments: true }],
    },
  },
  {
    files: ["src/hooks/**/*.ts"],
    rules: {
      "no-restricted-syntax": owners("[id.name!=/^use[A-Z]/]", "A hook file holds hooks: move this to a class."),
    },
  },
);
