/**
 * The source scan behind the `oakestraAddon()` class checks, for `@oakestra/eslint-config`: its
 * class rules (`oakestra/default-palette` and the others) run the same function on the same text,
 * so the editor and the build report the same classes under the same rule names and honour the
 * same `oakestra-style-ignore` comments.
 *
 * Node only, like `./vite`, but without its Vite and Module Federation imports, because ESLint
 * loads it on every run. Not part of `sharedDeps`.
 */
export { CLASS_RULES, findClassIssues, type ClassIssue, type ClassRule } from './css-prefix.ts';
