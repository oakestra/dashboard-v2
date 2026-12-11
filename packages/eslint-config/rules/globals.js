/**
 * Value references to browser globals that no local binding shadows: configured globals resolve to a
 * variable without definitions, unconfigured ones stay unresolved (`through`). Either way a local
 * `const fetch = ...` or an imported `fetch` is not reported.
 *
 * @param {import('eslint').Scope.Scope} globalScope
 * @param {ReadonlySet<string>} names
 * @returns {import('eslint').Scope.Reference[]}
 */
export function globalReferences(globalScope, names) {
  const references = [];
  for (const variable of globalScope.variables) {
    if (names.has(variable.name) && variable.defs.length === 0) {
      references.push(...variable.references);
    }
  }
  for (const reference of globalScope.through) {
    if (names.has(reference.identifier.name)) references.push(reference);
  }
  // typescript-eslint's scope manager also records type positions (`let x: XMLHttpRequest`),
  // which run nothing.
  return references.filter((reference) => reference.isValueReference !== false);
}

/** Names under which code reaches the global object. */
export const GLOBAL_OBJECTS = new Set(['window', 'globalThis', 'self']);

/**
 * `window.x`, `globalThis['x']`: the name of the global property a member expression on the
 * global object reads, or undefined.
 *
 * @param {import('estree').Node} node
 * @param {ReadonlySet<import('estree').Node>} globalObjects from `globalObjectIdentifiers`
 */
export function globalObjectProperty(node, globalObjects) {
  if (node.type !== 'MemberExpression') return undefined;
  if (node.object.type !== 'Identifier' || !globalObjects.has(node.object)) return undefined;
  if (!node.computed && node.property.type === 'Identifier') return node.property.name;
  if (
    node.computed &&
    node.property.type === 'Literal' &&
    typeof node.property.value === 'string'
  ) {
    return node.property.value;
  }
  return undefined;
}

/**
 * The identifiers in the file that refer to the global object itself (`window`, `globalThis`,
 * `self`, not shadowed).
 *
 * @param {import('eslint').Scope.Scope} globalScope
 * @returns {Set<import('estree').Identifier>}
 */
export function globalObjectIdentifiers(globalScope) {
  return new Set(
    globalReferences(globalScope, GLOBAL_OBJECTS).map((reference) => reference.identifier),
  );
}
