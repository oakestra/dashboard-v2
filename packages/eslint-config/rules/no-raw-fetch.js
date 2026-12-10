import { globalObjectIdentifiers, globalObjectProperty, globalReferences } from './globals.js';

const NAMES = new Set(['fetch', 'XMLHttpRequest']);

/** @type {import('eslint').Rule.RuleModule} */
export default {
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Disallow fetch() and XMLHttpRequest in addon code; the SDK clients send the token and parse errors.',
    },
    schema: [],
    messages: {
      raw:
        '{{name}} bypasses the dashboard session. Use useAddonClient() for your own backend or ' +
        "useOakestraApi() for the system-manager: both send the user's token, refresh it and turn " +
        'failures into an ApiError with a readable message.',
    },
  },
  create(context) {
    return {
      'Program:exit'(program) {
        const globalScope = context.sourceCode.getScope(program);
        for (const { identifier } of globalReferences(globalScope, NAMES)) {
          context.report({ node: identifier, messageId: 'raw', data: { name: identifier.name } });
        }
        const globalObjects = globalObjectIdentifiers(globalScope);
        for (const identifier of globalObjects) {
          const member = identifier.parent;
          const name = member && globalObjectProperty(member, globalObjects);
          if (name !== undefined && NAMES.has(name)) {
            context.report({ node: member, messageId: 'raw', data: { name } });
          }
        }
      },
    };
  },
};
