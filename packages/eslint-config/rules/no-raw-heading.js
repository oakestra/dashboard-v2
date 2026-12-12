/** @type {import('eslint').Rule.RuleModule} */
export default {
  meta: {
    type: 'suggestion',
    docs: {
      description: 'Disallow <h1> in addon code; the page title comes from Page in @oakestra/ui.',
    },
    schema: [],
    messages: {
      h1:
        'A page has one h1 and Page renders it: pass the title to <Page title="..."> from ' +
        '@oakestra/ui. Inside the page start at h2, or use PageSection and SectionCard, which ' +
        'pick the level for you.',
    },
  },
  create(context) {
    return {
      JSXOpeningElement(node) {
        if (node.name.type === 'JSXIdentifier' && node.name.name === 'h1') {
          context.report({ node, messageId: 'h1' });
        }
      },
    };
  },
};
