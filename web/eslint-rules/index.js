// Studio's own lint rules: one rule per bug class Studio has actually shipped.
// Each rule names the bug it prevents; see docs/lint-rules.md.
import ts from 'typescript'

const rule = (description, message, create) => ({
  meta: { type: 'problem', docs: { description }, messages: { bad: message }, schema: [] },
  create,
})

const calleeName = (callee) =>
  callee.type === 'Identifier' ? callee.name : callee.type === 'MemberExpression' && !callee.computed ? callee.property.name : undefined

// 1. undakit-ui #265: the cart kept a copy of the product row and checked stock against it.
const STALE_FIELD = /stock|price|qty|quantity|available|balance|on_hand/i
const STORE_WRITE = /^(set|add|update|push|put|save|replace)/
const noStaleRowCopy = rule(
  'Do not copy server rows into state, and do not read stock or price off a stored row.',
  'Do not keep a copy of a server/query row in state or a store, or read stock/price off it: it goes stale. Store the key and look the row up from the query at read time.',
  (context) => ({
    MemberExpression(node) {
      const inner = node.object
      if (inner.type === 'MemberExpression' && !inner.computed && inner.property.name === 'row' && !node.computed && STALE_FIELD.test(node.property.name)) context.report({ node, messageId: 'bad' })
    },
    'CallExpression > ObjectExpression > Property'(node) {
      const call = node.parent.parent
      if (node.key.type === 'Identifier' && node.key.name === 'row' && STORE_WRITE.test(calleeName(call.callee) ?? '')) context.report({ node, messageId: 'bad' })
    },
  }),
)

// 2. #266: denominations arrived as JSON numbers and text.split crashed the till close.
const STRING_METHODS = new Set(['split', 'trim', 'trimStart', 'trimEnd', 'startsWith', 'endsWith', 'replace', 'replaceAll', 'toLowerCase', 'toUpperCase', 'padStart', 'padEnd', 'localeCompare', 'charAt'])
const noUntypedStringMethod = rule(
  'String methods need a value known to be a string.',
  'This value is not known to be a string (any/unknown wire data). Convert with String(...) or parse it with a typed parser first.',
  (context) => {
    const services = context.sourceCode.parserServices
    if (!services?.program) return {}
    return {
      'CallExpression > MemberExpression.callee'(node) {
        if (node.computed || !STRING_METHODS.has(node.property.name)) return
        const type = services.getTypeAtLocation(node.object)
        if (type.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) context.report({ node, messageId: 'bad' })
      },
    }
  },
)
const API_METHODS = new Set(['get', 'post', 'put', 'patch', 'delete'])
const noUntypedApiCall = rule(
  'API calls must name their response type.',
  'Give api.<method> the generated contract type of the response (api.get<Type>(...)) so wire values are not assumed.',
  (context) => ({
    CallExpression(node) {
      const callee = node.callee
      if (callee.type === 'MemberExpression' && !callee.computed && callee.object.type === 'Identifier' && callee.object.name === 'api' && API_METHODS.has(callee.property.name) && !node.typeArguments) context.report({ node, messageId: 'bad' })
    },
  }),
)

// 3. Owner rule: no vertical names in client code. Configure them in the pack's catalog.
const VERTICAL_WORDS = /^(close_session|expected_cash|record_pay_out|record_pay_in|refund_lookup|my_sales|record_sale|Paid|Held|till_session|sale_number|held_at|variance|closing_count|Deals|contacts|companies)$/
const noVerticalVocabulary = rule(
  'No vertical (POS, CRM) vocabulary in client code.',
  'Vertical vocabulary ("{{value}}") belongs in the config pack. Read the name from the catalog or manifest instead.',
  (context) => {
    const check = (node, value) => {
      if (typeof value === 'string' && VERTICAL_WORDS.test(value)) context.report({ node, messageId: 'bad', data: { value } })
    }
    return {
      Literal: (node) => check(node, node.value),
      TemplateLiteral: (node) => { if (node.expressions.length === 0) check(node, node.quasis[0].value.cooked) },
    }
  },
)

// 4. #266: returns.ts silently picked one of two matching queries when the pack added a second.
const noAmbiguousCatalogFind = rule(
  'Catalog lookups must not silently pick the first match.',
  '.find() on the catalog silently picks one of several matches. Filter, then require exactly one match and report the ambiguity.',
  (context) => ({
    CallExpression(node) {
      const callee = node.callee
      if (callee.type !== 'MemberExpression' || callee.computed || callee.property.name !== 'find') return
      const target = callee.object.type === 'ChainExpression' ? callee.object.expression : callee.object
      if (target.type === 'MemberExpression' && !target.computed && /^published_(queries|operations)$/.test(target.property.name)) context.report({ node, messageId: 'bad' })
    },
  }),
)

// 5. Owner rule: every control comes from src/components/ui.
const NATIVE_INPUT_TYPES = new Set(['date', 'time', 'datetime-local', 'month', 'week'])
const noNativeControl = rule(
  'Use the component library instead of native browser controls.',
  'Use the component library (src/components/ui: ui/select, FrankenDateField, Dialog) instead of native <select>, date/time inputs, <dialog> or window.alert/confirm/prompt.',
  (context) => ({
    JSXOpeningElement(node) {
      if (node.name.type !== 'JSXIdentifier') return
      if (node.name.name === 'select' || node.name.name === 'dialog') return context.report({ node, messageId: 'bad' })
      if (node.name.name !== 'input') return
      const type = node.attributes.find((attr) => attr.type === 'JSXAttribute' && attr.name.name === 'type')
      if (type?.value?.type === 'Literal' && NATIVE_INPUT_TYPES.has(type.value.value)) context.report({ node, messageId: 'bad' })
    },
    CallExpression(node) {
      const callee = node.callee
      const isWindow = callee.type === 'MemberExpression' && callee.object.type === 'Identifier' && callee.object.name === 'window'
      if ((callee.type === 'Identifier' || isWindow) && ['alert', 'confirm', 'prompt'].includes(calleeName(callee))) context.report({ node, messageId: 'bad' })
    },
  }),
)

// 6. Owner rule: app chrome must fit; hide scrollbars where scrolling is unavoidable.
const SCROLLS = /(^|\s)overflow-(x-|y-)?(auto|scroll)(\s|$)/
const HIDDEN = /\[scrollbar-width:none\]|ws-scroll-row/
const noVisibleScrollbar = rule(
  'Scrolling containers hide their scrollbar.',
  'This class list scrolls but shows a scrollbar. Add [scrollbar-width:none] [&::-webkit-scrollbar]:hidden (or ws-scroll-row) in the same string.',
  (context) => {
    const check = (node, value) => {
      if (typeof value === 'string' && SCROLLS.test(value) && !HIDDEN.test(value)) context.report({ node, messageId: 'bad' })
    }
    return {
      Literal: (node) => check(node, node.value),
      TemplateElement: (node) => check(node, node.value.cooked),
    }
  },
)

// 7. schema.workflow is retired; fixtures that kept it hid views from real tenants.
const noRetiredSchemaField = rule(
  'Do not use the retired schema.workflow field.',
  'schema.workflow is retired (the Engine never sends it). Use the v2 workflow/automation contract.',
  (context) => ({
    MemberExpression(node) {
      if (!node.computed && node.property.name === 'workflow' && node.object.type === 'Identifier' && node.object.name === 'schema') context.report({ node, messageId: 'bad' })
    },
    "Property[key.name='schema'] > ObjectExpression > Property[key.name='workflow']"(node) {
      context.report({ node, messageId: 'bad' })
    },
  }),
)

// 9. Owner rule: outside src/components/ui, UI is composed only from library components.
const libraryOnlyJsx = rule(
  'Render library components, not intrinsic HTML/SVG elements.',
  'Outside src/components/ui, render components from the library instead of the intrinsic <{{name}}> element.',
  (context) => ({
    JSXOpeningElement(node) {
      const name = node.name.type === 'JSXIdentifier' ? node.name.name : node.name.type === 'JSXNamespacedName' ? `${node.name.namespace.name}:${node.name.name.name}` : undefined
      if (name && /^[a-z]/.test(name)) context.report({ node, messageId: 'bad', data: { name } })
    },
  }),
)
const UI_PACKAGES = /^(lucide-react|@base-ui\/|@radix-ui\/|@headlessui\/|@xyflow\/react|react-markdown|react-mockframe|@codemirror\/|cmdk$|vaul$|sonner$)/
const libraryOnlyImports = rule(
  'Import UI only from the component library.',
  'Import UI from src/components/ui (re-export {{source}} there) instead of the third-party UI package.',
  (context) => ({
    ImportDeclaration(node) {
      if (UI_PACKAGES.test(node.source.value)) context.report({ node, messageId: 'bad', data: { source: node.source.value } })
    },
  }),
)

export default {
  meta: { name: 'studio' },
  rules: {
    'no-stale-row-copy': noStaleRowCopy,
    'no-untyped-string-method': noUntypedStringMethod,
    'no-untyped-api-call': noUntypedApiCall,
    'no-vertical-vocabulary': noVerticalVocabulary,
    'no-ambiguous-catalog-find': noAmbiguousCatalogFind,
    'no-native-control': noNativeControl,
    'no-visible-scrollbar': noVisibleScrollbar,
    'no-retired-schema-field': noRetiredSchemaField,
    'library-only-jsx': libraryOnlyJsx,
    'library-only-imports': libraryOnlyImports,
  },
}
