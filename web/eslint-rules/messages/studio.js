// Messages for Studio's own rules and the no-restricted-* bans. Rules marked
// `own: true` report several messages (one per selector) that are written in
// eslint.config.js; the processor keeps those and only adds the rule id.
export default {
  'studio/no-stale-row-copy': {
    problem: 'A copy of a server row kept in state or a store goes stale, so stock and price checks read old values (undakit-ui #265).',
    fix: 'Fix: store the row key and look the row up from the TanStack Query data at read time.',
    before: "addLine({ id, row: product })\nif (qty > line.row.stock) warn()",
    after: "addLine({ id })\nconst product = rowsById.get(line.id)\nif (product && qty > product.stock) warn()",
  },
  'studio/no-untyped-string-method': {
    problem: 'A string method is called on an any/unknown wire value that may be a number or null (the till close crash, #266).',
    fix: 'Fix: convert with String(value) or parse the response with its generated contract type first.',
    before: 'denomination.label.split(" ")',
    after: 'String(denomination.label).split(" ")',
  },
  'studio/no-untyped-api-call': {
    problem: 'An api call without a response type lets wire values be assumed to have any shape.',
    fix: 'Fix: pass the generated contract type, api.get<ContractType>(path), or parse the result.',
    before: "const data = await api.get('/api/v1/x')",
    after: "const data = await api.get<XResponse>('/api/v1/x')",
  },
  'studio/no-vertical-vocabulary': {
    problem: 'A POS or CRM name is hard-coded in client code; verticals are config packs, not code.',
    fix: 'Fix: read the operation, query, status or field name from the catalog or manifest.',
    before: "runOperation('close_session')",
    after: 'runOperation(manifest.session.close_operation)',
  },
  'studio/no-ambiguous-catalog-find': {
    problem: '.find() on the catalog silently picks one of several matching queries or operations (#266).',
    fix: 'Fix: filter, then require exactly one match and report the ambiguity to the user.',
    before: 'catalog.published_queries.find((q) => q.owner_module_id === owner)',
    after: 'const matches = catalog.published_queries.filter((q) => q.owner_module_id === owner)\nif (matches.length !== 1) return { error: "ambiguous" }',
  },
  'studio/no-native-control': {
    problem: 'Native selects, date/time inputs, dialogs and window.alert/confirm/prompt bypass the component library.',
    fix: 'Fix: use SelectField, DatePicker, Dialog or ConfirmDialog from src/components/ui.',
    before: '<select value={v} onChange={set}>…</select>\nif (confirm("Delete?")) remove()',
    after: '<SelectField value={v} onValueChange={set} options={options} />\n<ConfirmDialog onConfirm={remove} />',
  },
  'studio/no-visible-scrollbar': {
    problem: 'A scrolling container shows a scrollbar in app chrome.',
    fix: 'Fix: make the content fit, or add [scrollbar-width:none] [&::-webkit-scrollbar]:hidden (or ws-scroll-row) to the same class string.',
    before: '<ScrollArea className="overflow-y-auto">',
    after: '<ScrollArea className="overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">',
  },
  'studio/no-retired-schema-field': {
    problem: 'schema.workflow is retired; the Engine never sends it, so code or fixtures using it never match real tenants.',
    fix: 'Fix: use the v2 workflow/automation contract.',
    before: 'const states = schema.workflow?.states',
    after: 'const states = workflowFor(doctype)?.states',
  },
  'studio/library-only-jsx': {
    problem: 'Feature code renders an intrinsic HTML/SVG element instead of a library component.',
    fix: 'Fix: compose the UI from src/components/ui (Card, Button, Field, Table, …); add a missing primitive to the library first.',
    before: '<div className="card"><button onClick={save}>Save</button></div>',
    after: '<Card><Button onClick={save}>Save</Button></Card>',
  },
  'studio/library-only-imports': {
    problem: 'Feature code imports a third-party UI package directly.',
    fix: 'Fix: import it from src/components/ui; wrap or re-export it there first.',
    before: "import { Trash } from 'lucide-react'",
    after: "// after re-exporting it from the library\nimport { Trash } from '@/components/ui/icons'",
  },
  'no-restricted-imports': {
    own: true,
    problem: 'useEffect, useLayoutEffect and useInsertionEffect are banned in Studio: they re-sync state after render and cause stale data.',
    fix: 'Fix: derive the value during render, move it into the event handler, use TanStack Query for data, useSyncExternalStore for subscriptions, a key to reset state, or a ref callback for the DOM.',
    before: "import { useEffect } from 'react'\nuseEffect(() => setTotal(a + b), [a, b])",
    after: 'const total = a + b',
  },
  'no-restricted-syntax': {
    own: true,
    problem: 'An effect hook is called (directly or as React.useEffect); effects are banned in Studio.',
    fix: 'Fix: derive during render, use the event handler, TanStack Query, useSyncExternalStore, a key, or a ref callback.',
    before: 'React.useEffect(() => { inputRef.current?.focus() }, [])',
    after: '<Input ref={(node) => node?.focus()} />',
  },
  'no-restricted-globals': {
    own: true,
    problem: 'localStorage/sessionStorage is used directly and throws in private windows or when storage is blocked.',
    fix: 'Fix: use readLocalValue/writeLocalValue or readSessionValue/writeSessionValue from src/lib/browser-storage.ts.',
    before: "localStorage.getItem('cart')",
    after: "readLocalValue('cart')",
  },
  'no-restricted-properties': {
    own: true,
    problem: 'window.localStorage/window.sessionStorage is used directly and throws when storage is blocked.',
    fix: 'Fix: use the helpers in src/lib/browser-storage.ts.',
    before: "window.sessionStorage.setItem('k', v)",
    after: "writeSessionValue('k', v)",
  },
}
