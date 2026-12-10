/**
 * The source checks of `oakestraAddon()` as ESLint rules, one per build rule and under the same
 * name, so `// oakestra-style-ignore default-palette` silences the editor and the build alike.
 * They run the SDK's own scanner (`@oakestra/dashboard-sdk/style-check`) on the whole file instead
 * of walking the AST: it finds classes in every string and template literal, wherever they are
 * passed, exactly as the build does. `unused-class` needs the generated CSS and stays a build check.
 */
import { CLASS_RULES, findClassIssues } from '@oakestra/dashboard-sdk/style-check';

/** Rule names, `unused-class` left out. */
export const LINT_CLASS_RULES = CLASS_RULES.filter((rule) => rule !== 'unused-class');

const DESCRIPTIONS = {
  'misplaced-prefix': 'Require the addon prefix as the first segment of a class (ex:sm:flex).',
  important: 'Disallow !important in addon classes.',
  'arbitrary-color': 'Disallow literal colours in arbitrary class values.',
  'arbitrary-font-size': 'Disallow arbitrary font sizes in classes.',
  'default-palette': "Disallow Tailwind's default colour palette in classes.",
  gradient: 'Disallow gradient classes.',
  'heavy-shadow': 'Disallow shadows heavier than shadow-xs.',
};

/**
 * Every rule of a file reads the same scan. Keyed by the SourceCode object, which ESLint creates
 * once per file and lint run, so a fixed or edited text gets a new scan.
 *
 * @type {WeakMap<object, { prefix: string, issues: import('@oakestra/dashboard-sdk/style-check').ClassIssue[] }>}
 */
const scans = new WeakMap();

function issuesOf(context, prefix) {
  const { sourceCode } = context;
  let scan = scans.get(sourceCode);
  if (scan === undefined || scan.prefix !== prefix) {
    scan = { prefix, issues: findClassIssues(sourceCode.text, prefix, context.filename) };
    scans.set(sourceCode, scan);
  }
  return scan.issues;
}

/** The candidate's position on its line; the scanner reports lines only. */
function locate(sourceCode, issue) {
  const text = sourceCode.lines[issue.line - 1] ?? '';
  const column = Math.max(0, text.indexOf(issue.candidate));
  return {
    start: { line: issue.line, column },
    end: { line: issue.line, column: column + issue.candidate.length },
  };
}

/** @returns {import('eslint').Rule.RuleModule} */
function classRule(name) {
  return {
    meta: {
      type: 'suggestion',
      docs: { description: DESCRIPTIONS[name] },
      schema: [],
      messages: {
        issue: '{{candidate}}: {{message}}{{suggestion}}',
        noPrefix:
          'Set settings.oakestra.prefix to the addon prefix (the prefix option of oakestraAddon() ' +
          "in vite.config.ts), or use addon({ prefix }) from '@oakestra/eslint-config/addon'.",
      },
    },
    create(context) {
      const prefix = context.settings.oakestra?.prefix;
      return {
        Program(program) {
          if (typeof prefix !== 'string' || !/^[a-z]+$/.test(prefix)) {
            // One rule says so; seven identical reports per file would bury it.
            if (name === 'misplaced-prefix')
              context.report({ node: program, messageId: 'noPrefix' });
            return;
          }
          for (const issue of issuesOf(context, prefix)) {
            if (issue.rule !== name) continue;
            context.report({
              loc: locate(context.sourceCode, issue),
              messageId: 'issue',
              data: {
                candidate: issue.candidate,
                message: issue.message,
                suggestion: issue.suggestion === undefined ? '' : ` Try ${issue.suggestion}.`,
              },
            });
          }
        },
      };
    },
  };
}

export const classRules = Object.fromEntries(
  LINT_CLASS_RULES.map((name) => [name, classRule(name)]),
);
