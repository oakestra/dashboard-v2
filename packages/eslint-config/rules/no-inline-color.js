/**
 * Colours written as values (`style={{ color: '#3b82f6' }}`, `stroke="red"`, a chart config
 * `{ color: 'rgb(...)' }`) ignore the dark theme and the dashboard palette. Classes are the
 * class rules' business (`ex:bg-[#fff]` is `arbitrary-color`); this rule looks at everything else.
 */

/** A string that is nothing but one colour: hex, or a colour function not derived from a token. */
const WHOLE_COLOR =
  /^\s*(?:#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\((?!\s*from\s+var\().*\))\s*$/i;

/** A colour somewhere inside a longer value (`1px solid #ccc`, `0 0 4px rgb(0 0 0 / 0.2)`). */
const CONTAINED_COLOR =
  /(?:^|[\s,(])#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})(?![\w-])|(?<![\w-])(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\((?!\s*from\s+var\()/i;

/** CSS named colours; `transparent`, `currentcolor` and `inherit` are fine and not listed. */
const NAMED_COLORS = new Set(
  (
    'aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue ' +
    'blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk ' +
    'crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki ' +
    'darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen ' +
    'darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue ' +
    'dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite ' +
    'gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki ' +
    'lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan ' +
    'lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen ' +
    'lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen ' +
    'magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen ' +
    'mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream ' +
    'mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid ' +
    'palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum ' +
    'powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown ' +
    'seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen ' +
    'steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen'
  ).split(' '),
);

/** Style properties and SVG/JSX attributes whose value is or contains a colour. */
const COLOR_PROPERTY =
  /^(?:color|fill|stroke|stopColor|floodColor|lightingColor|background|border|outline|boxShadow|textShadow|caretColor|accentColor|columnRule|textDecoration|textDecorationColor|[a-zA-Z]*Color)$|^(?:background|border|outline)[A-Z]/;

const COLOR_ATTRIBUTES = new Set([
  'color',
  'fill',
  'stroke',
  'stopColor',
  'floodColor',
  'lightingColor',
  'backgroundColor',
]);

/** JSX attributes that are never colours, so `href="#add"` or `id="#bad"` stay quiet. */
const NON_COLOR_ATTRIBUTE = /^(?:href|to|id|key|className|class|src|alt|title|aria-.*|data-.*)$/;

function containsNamedColor(value) {
  return value
    .toLowerCase()
    .split(/[\s,()/]+/)
    .some((word) => NAMED_COLORS.has(word));
}

/** The string of a literal or an interpolation-free template, else undefined. */
function stringValue(node) {
  if (node.type === 'Literal' && typeof node.value === 'string') return node.value;
  if (node.type === 'TemplateLiteral' && node.expressions.length === 0) {
    return node.quasis[0].value.cooked ?? undefined;
  }
  return undefined;
}

function keyName(property) {
  if (property.type !== 'Property') return undefined;
  if (!property.computed && property.key.type === 'Identifier') return property.key.name;
  return stringValue(property.key);
}

/** The nearest JSX attribute the string belongs to, through containers and conditionals. */
function enclosingAttribute(node) {
  let current = node.parent;
  while (current) {
    if (current.type === 'JSXAttribute') return current;
    if (
      current.type === 'JSXExpressionContainer' ||
      current.type === 'ConditionalExpression' ||
      current.type === 'LogicalExpression' ||
      current.type === 'TSAsExpression' ||
      current.type === 'TSSatisfiesExpression'
    ) {
      current = current.parent;
      continue;
    }
    return undefined;
  }
  return undefined;
}

/** @type {import('eslint').Rule.RuleModule} */
export default {
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Disallow literal colours in style props and strings; use the theme tokens so dark mode works.',
    },
    schema: [],
    messages: {
      literal:
        '"{{value}}" is a fixed colour: it ignores the dark theme and the dashboard palette. Use a ' +
        'token instead: a class such as bg-muted or text-destructive, var(--chart-1) and the other ' +
        'CSS variables in a style or chart config, or seriesColor() from @oakestra/ui/chart.',
    },
  },
  create(context) {
    const report = (node, value) =>
      context.report({ node, messageId: 'literal', data: { value: value.trim() } });

    const check = (node) => {
      const value = stringValue(node);
      if (value === undefined || value.trim() === '') return;
      const parent = node.parent;
      if (parent.type === 'ImportDeclaration' || parent.type === 'ExportNamedDeclaration') return;
      if (parent.type === 'ExportAllDeclaration' || parent.type === 'ImportExpression') return;
      // Object keys are names, not values.
      if (parent.type === 'Property' && parent.key === node) return;

      const attribute = enclosingAttribute(node);
      const attributeName =
        attribute && attribute.name.type === 'JSXIdentifier' ? attribute.name.name : undefined;
      if (attributeName !== undefined && NON_COLOR_ATTRIBUTE.test(attributeName)) return;

      const property = parent.type === 'Property' && parent.value === node ? keyName(parent) : '';
      const colorContext =
        (attributeName !== undefined && COLOR_ATTRIBUTES.has(attributeName)) ||
        (property !== undefined && COLOR_PROPERTY.test(property));

      if (colorContext) {
        if (CONTAINED_COLOR.test(value) || containsNamedColor(value)) report(node, value);
      } else if (WHOLE_COLOR.test(value)) {
        report(node, value);
      }
    };

    return { Literal: check, TemplateLiteral: check };
  },
};
