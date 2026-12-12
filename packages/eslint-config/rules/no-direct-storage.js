import { globalObjectIdentifiers, globalObjectProperty, globalReferences } from './globals.js';

const NAMES = new Set(['localStorage', 'sessionStorage']);

/** @type {import('eslint').Rule.RuleModule} */
export default {
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Disallow localStorage and sessionStorage in addon code; usePreference() scopes values to the user.',
    },
    schema: [],
    messages: {
      direct:
        '{{name}} is shared by every user of this browser and every addon. Use usePreference() ' +
        'from @oakestra/dashboard-sdk: it keeps the value per user and addon, and the test host ' +
        'replaces it with memory. Settings other people depend on belong in your backend.',
    },
  },
  create(context) {
    return {
      'Program:exit'(program) {
        const globalScope = context.sourceCode.getScope(program);
        for (const { identifier } of globalReferences(globalScope, NAMES)) {
          context.report({
            node: identifier,
            messageId: 'direct',
            data: { name: identifier.name },
          });
        }
        const globalObjects = globalObjectIdentifiers(globalScope);
        for (const identifier of globalObjects) {
          const member = identifier.parent;
          const name = member && globalObjectProperty(member, globalObjects);
          if (name !== undefined && NAMES.has(name)) {
            context.report({ node: member, messageId: 'direct', data: { name } });
          }
        }
      },
    };
  },
};
