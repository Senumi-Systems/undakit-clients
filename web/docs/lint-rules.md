# Lint rules

`eslint.config.js` sets every rule to `error`. `bun run lint:ci` (`scripts/lint-ratchet.mjs`) counts errors per rule and fails when any rule's count rises above `lint-baseline.json`. The backlog may only shrink: after fixing problems run `bun run lint:ci --update` to lower the baseline. Never raise it to let new code in. `bun run lint` shows every problem, baselined or not.

Disabling the React, effect, Studio or `no-restricted-*` rules with an `eslint-disable` comment is itself an error (`@eslint-community/eslint-comments/no-restricted-disable`); other disables need a `-- reason` (`require-description`).

## No effects (`no-restricted-imports`, `no-restricted-syntax`)

`useEffect`, `useLayoutEffect` and `useInsertionEffect` (imported or as `React.useEffect`) are banned. Source: [You Might Not Need an Effect](https://react.dev/learn/you-might-not-need-an-effect). There is no escape hatch: true external-system sync uses `useSyncExternalStore` or a ref callback with cleanup (React 19). Reach for:

| Instead of an effect that… | Use |
|---|---|
| computes a value from props/state | compute it during render (`useMemo` only if slow) |
| reacts to a user action | the event handler |
| fetches data | TanStack Query or a Router loader |
| subscribes to a store, media query, online state | `useSyncExternalStore` |
| resets state when a prop changes | a `key` on the component ([Preserving and Resetting State](https://react.dev/learn/preserving-and-resetting-state)) |
| focuses, measures or wires a DOM node / widget | a ref callback (returns cleanup) or the event handler |

`eslint-plugin-react-you-might-not-need-an-effect` (strict) names the specific anti-pattern in the effects that remain (derived state, chained updates, passing data to the parent, resetting on prop change).

## Rules of React (`react-hooks/*`, all rules of v7)

[Rules of React](https://react.dev/reference/rules): `rules-of-hooks`, `exhaustive-deps`; [components must be pure](https://react.dev/learn/keeping-components-pure): `purity`, `globals`, `set-state-in-render`; [never mutate props/state](https://react.dev/reference/rules/components-and-hooks-must-be-pure): `immutability`; [refs not read during render](https://react.dev/reference/react/useRef): `refs`; [no components defined inside components](https://react.dev/learn/preserving-and-resetting-state#different-components-at-the-same-position-reset-state): `static-components`; plus the React Compiler diagnostics (`use-memo`, `preserve-manual-memoization`, `unsupported-syntax`, `todo`, ...). Where `@eslint-react` has the same rule it is turned off so each problem counts once.

## JSX and component smells (`@eslint-react/*`, strict-type-checked)

Keys: `no-missing-key`, `no-duplicate-key`, `no-array-index-key` ([Rendering lists](https://react.dev/learn/rendering-lists#keeping-list-items-in-order-with-key)). Stable identities: `no-unstable-context-value` (memoize the Provider value), `no-unstable-default-props` (hoist default objects), `no-nested-component-definitions`. React 19: `no-forward-ref` (ref is a prop), `no-context-provider` (`<Context>`), `no-use-context` (`use`), no class components / string refs / legacy lifecycles. Rendering: `no-leaked-conditional-rendering` (`0 &&`), `jsx-no-useless-fragment`, `jsx-no-children-prop`, `no-children-*`/`no-clone-element` (pass data as props). DOM: `dom-no-dangerously-set-innerhtml`, `dom-no-missing-button-type`, unsafe `target=_blank`, leaked listeners/timers. `eslint-plugin-react` is not used: it does not support ESLint 10.

## Accessibility (`jsx-a11y-x/*`, strict)

`eslint-plugin-jsx-a11y-x` is the ESLint 10 compatible fork of `eslint-plugin-jsx-a11y` (which supports ESLint up to 9). Labels, keyboard handlers on clickable elements, roles, `autoFocus`.

## TypeScript and code smells

`typescript-eslint` strict-type-checked + stylistic-type-checked (`no-explicit-any`, `no-floating-promises`, `no-misused-promises`, `no-unnecessary-condition`, `no-non-null-assertion`, `switch-exhaustiveness-check`, `consistent-type-imports`, unsafe-any family). `eslint-plugin-sonarjs` recommended (`cognitive-complexity` 15, `no-identical-functions`, `no-collapsible-if`, `no-duplicate-string`, ...). Core: `complexity` 15, `max-depth` 4, `max-params` 4 (use an options object), `max-nested-callbacks` 4, `max-lines-per-function` 150, `max-lines` 400, `no-nested-ternary`, `eqeqeq`, `no-param-reassign`, `prefer-const`, `no-console` (warn/error allowed). Tests skip the size limits and `no-duplicate-string`.

## The component library

The library is `src/components/ui/**` (one folder: `primitives.tsx`, `button.tsx`, `input.tsx`, `select-field.tsx`, `date-picker.tsx`, `table.tsx`, `dialog.tsx`, `scroll-area.tsx`, …). It is the only place allowed to render intrinsic elements, native controls and third-party UI packages. Tests and fixtures are exempt from `library-only-jsx`.

## Studio rules (`eslint-rules/index.js`, `studio/*`)

Each one is a bug Studio has shipped.

| Rule | Bug it prevents | Do instead |
|---|---|---|
| `no-stale-row-copy` | Cart kept a copy of the product row and checked stock against it: "only 0 in stock" while the card showed 10 (#265). Flags a `row:` property passed to a `set*/add*/update*` call and reading `.row.<stock/price/qty…>`. | Store the key; look the row up from the query at read time. |
| `no-untyped-string-method` | Denominations arrived as JSON numbers and `text.split` crashed the till close (#266). Flags string methods on `any`/`unknown` values. | `String(value)` or a typed parser. |
| `no-untyped-api-call` | Same class: `api.get('/x')` with no response type lets wire values be assumed. | `api.get<ContractType>(...)` with the generated contract type. |
| `no-vertical-vocabulary` | POS/CRM names hard-coded in client code (owner rule: no vertical names). Flags literals like `'close_session'`, `'Paid'`, `'till_session'`, `'Deals'` outside tests/fixtures. | Read the name from the catalog or manifest. |
| `no-ambiguous-catalog-find` | `returns.ts` silently picked one query when the pack added a second (#266). Flags `.find()` on `published_queries`/`published_operations`. | Filter, require exactly one match, report ambiguity. |
| `no-native-control` | Native `<select>`, date/time inputs, `<dialog>`, `window.alert/confirm/prompt` outside `src/components/ui/**`. | The component library (`ui/select`, `FrankenDateField`, Dialog). |
| `no-visible-scrollbar` | Visible scrollbars in app chrome. Flags a class string with `overflow-(x-\|y-)auto/scroll` and no `[scrollbar-width:none]`/`ws-scroll-row`. Heuristic: only sees one string at a time. | Make it fit, or add `[scrollbar-width:none] [&::-webkit-scrollbar]:hidden`. |
| `library-only-jsx` | Owner rule: feature code composes UI only from the component library. Flags every intrinsic element (`<div>`, `<span>`, `<button>`, `<svg>`, …) outside the library. | A component from `src/components/ui`. |
| `library-only-imports` | Same rule for packages: `lucide-react`, `@base-ui/*`, `@radix-ui/*`, `@headlessui/*`, `@xyflow/react`, `react-markdown`, `react-mockframe`, `@codemirror/*` outside the library. | Re-export or wrap it in `src/components/ui`. |
| `no-retired-schema-field` | Fixtures kept `schema.workflow`, so views never showed on real tenants. | The v2 workflow/automation contract. |

`no-restricted-globals` / `no-restricted-properties`: `localStorage`/`sessionStorage` only through `src/lib/browser-storage.ts` (which wraps access in try/catch).

<!-- Rule reference: generated by `node scripts/lint-docs.mjs`; edit eslint-rules/messages/*.js -->

## Rule reference

<a id="eslint-community-eslint-comments-disable-enable-pair"></a>
### @eslint-community/eslint-comments/disable-enable-pair

This eslint-disable has no matching eslint-enable, so the rule stays off for the rest of the file. Fix: use eslint-disable-next-line, or close the block with eslint-enable.

```tsx
// Before
/* eslint-disable no-console */
console.log(x)
// After
// eslint-disable-next-line no-console -- debug output for the CLI
console.log(x)
```

<a id="eslint-community-eslint-comments-no-aggregating-enable"></a>
### @eslint-community/eslint-comments/no-aggregating-enable

One eslint-enable comment re-enables rules from several disable comments, which hides what is turned back on. Fix: pair each eslint-disable with its own eslint-enable naming the same rules.

```tsx
// Before
/* eslint-disable a */
/* eslint-disable b */
/* eslint-enable */
// After
/* eslint-disable a */
/* eslint-enable a */
```

<a id="eslint-community-eslint-comments-no-duplicate-disable"></a>
### @eslint-community/eslint-comments/no-duplicate-disable

The same rule is disabled twice for this line. Fix: remove the duplicate eslint-disable comment.

```tsx
// Before
/* eslint-disable a */
// eslint-disable-next-line a
// After
/* eslint-disable a */
```

<a id="eslint-community-eslint-comments-no-restricted-disable"></a>
### @eslint-community/eslint-comments/no-restricted-disable

This rule may not be turned off with a comment in Studio; it guards React correctness, effects or Studio rules. Fix: change the code to satisfy the rule; existing hits are tracked in lint-baseline.json.

```tsx
// Before
// eslint-disable-next-line no-restricted-imports -- need it
import { useEffect } from 'react'
// After
const value = useMemo(() => derive(props), [props])
```

<a id="eslint-community-eslint-comments-no-unlimited-disable"></a>
### @eslint-community/eslint-comments/no-unlimited-disable

An eslint-disable comment without rule names turns off every rule. Fix: name the single rule you disable and give a reason after --.

```tsx
// Before
// eslint-disable-next-line
foo()
// After
// eslint-disable-next-line no-console -- CLI output
console.log(x)
```

<a id="eslint-community-eslint-comments-no-unused-disable"></a>
### @eslint-community/eslint-comments/no-unused-disable

This eslint-disable comment no longer suppresses anything. Fix: delete the comment.

```tsx
// Before
// eslint-disable-next-line no-console -- old
return x
// After
return x
```

<a id="eslint-community-eslint-comments-no-unused-enable"></a>
### @eslint-community/eslint-comments/no-unused-enable

This eslint-enable comment has no matching disable. Fix: delete the comment.

```tsx
// Before
/* eslint-enable no-console */
// After
// (comment removed)
```

<a id="eslint-community-eslint-comments-require-description"></a>
### @eslint-community/eslint-comments/require-description

This eslint-disable comment does not say why the rule is off. Fix: add the reason after " -- ", or fix the code instead.

```tsx
// Before
// eslint-disable-next-line no-console
console.log(x)
// After
// eslint-disable-next-line no-console -- CLI progress output
console.log(x)
```

<a id="eslint-react-dom-no-dangerously-set-innerhtml"></a>
### @eslint-react/dom-no-dangerously-set-innerhtml

dangerouslySetInnerHTML renders raw HTML and opens the page to script injection. Fix: render text or JSX; for Markdown use the library Markdown component in src/components/ui.

```tsx
// Before
<div dangerouslySetInnerHTML={{ __html: note }} />
// After
<Markdown source={note} />
```

<a id="eslint-react-dom-no-dangerously-set-innerhtml-with-children"></a>
### @eslint-react/dom-no-dangerously-set-innerhtml-with-children

An element has both children and dangerouslySetInnerHTML; React throws. Fix: pass children only.

```tsx
// Before
<p dangerouslySetInnerHTML={{ __html: h }}>x</p>
// After
<Text>{text}</Text>
```

<a id="eslint-react-dom-no-find-dom-node"></a>
### @eslint-react/dom-no-find-dom-node

findDOMNode was removed in React 19. Fix: attach a ref (or ref callback) to the element you need.

```tsx
// Before
findDOMNode(this)
// After
<Panel ref={(node) => measure(node)} />
```

<a id="eslint-react-dom-no-flush-sync"></a>
### @eslint-react/dom-no-flush-sync

flushSync forces a synchronous render and hurts performance. Fix: let React batch the update; read the DOM in a ref callback if you need the result.

```tsx
// Before
flushSync(() => setOpen(true))
// After
setOpen(true)
```

<a id="eslint-react-dom-no-hydrate"></a>
### @eslint-react/dom-no-hydrate

ReactDOM.hydrate was removed in React 19. Fix: use hydrateRoot from react-dom/client.

```tsx
// Before
hydrate(<App />, el)
// After
hydrateRoot(el, <App />)
```

<a id="eslint-react-dom-no-missing-button-type"></a>
### @eslint-react/dom-no-missing-button-type

A button without type submits the surrounding form by default. Fix: use the library Button (src/components/ui/button.tsx), or set type="button" or "submit".

```tsx
// Before
<button onClick={save}>Save</button>
// After
<Button type="button" onClick={save}>Save</Button>
```

<a id="eslint-react-dom-no-missing-iframe-sandbox"></a>
### @eslint-react/dom-no-missing-iframe-sandbox

An iframe without sandbox gives the embedded page full rights. Fix: add a sandbox attribute with only the permissions it needs.

```tsx
// Before
<iframe src={url} />
// After
<iframe src={url} sandbox="allow-scripts" title="Preview" />
```

<a id="eslint-react-dom-no-render"></a>
### @eslint-react/dom-no-render

ReactDOM.render was removed in React 19. Fix: use createRoot(el).render(...).

```tsx
// Before
render(<App />, el)
// After
createRoot(el).render(<App />)
```

<a id="eslint-react-dom-no-render-return-value"></a>
### @eslint-react/dom-no-render-return-value

The return value of ReactDOM.render is legacy and unreliable. Fix: use createRoot and a ref for the instance.

```tsx
// Before
const app = render(<App />, el)
// After
createRoot(el).render(<App ref={appRef} />)
```

<a id="eslint-react-dom-no-script-url"></a>
### @eslint-react/dom-no-script-url

javascript: URLs run code from an href and React blocks them. Fix: use a button with an onClick handler.

```tsx
// Before
<a href="javascript:void(0)" onClick={go}>Go</a>
// After
<Button type="button" onClick={go}>Go</Button>
```

<a id="eslint-react-dom-no-string-style-prop"></a>
### @eslint-react/dom-no-string-style-prop

style must be an object in React; a string does not work. Fix: use Tailwind classes, or a style object.

```tsx
// Before
<div style="color: red" />
// After
<Text className="text-red-600" />
```

<a id="eslint-react-dom-no-unknown-property"></a>
### @eslint-react/dom-no-unknown-property

This attribute is not a valid DOM property in React. Fix: use the React name (className, htmlFor, camelCase events) or a data-* attribute.

```tsx
// Before
<label class="x" for="id" />
// After
<Label className="x" htmlFor="id" />
```

<a id="eslint-react-dom-no-unsafe-iframe-sandbox"></a>
### @eslint-react/dom-no-unsafe-iframe-sandbox

allow-scripts together with allow-same-origin lets the iframe remove its own sandbox. Fix: drop one of the two permissions.

```tsx
// Before
<iframe sandbox="allow-scripts allow-same-origin" />
// After
<iframe sandbox="allow-scripts" />
```

<a id="eslint-react-dom-no-unsafe-target-blank"></a>
### @eslint-react/dom-no-unsafe-target-blank

target="_blank" without rel="noreferrer noopener" lets the new page control this tab. Fix: add rel="noreferrer noopener", or use the library link component.

```tsx
// Before
<a href={url} target="_blank">Docs</a>
// After
<a href={url} target="_blank" rel="noreferrer noopener">Docs</a>
```

<a id="eslint-react-dom-no-use-form-state"></a>
### @eslint-react/dom-no-use-form-state

useFormState was renamed in React 19. Fix: use useActionState from react.

```tsx
// Before
const [s, act] = useFormState(fn, init)
// After
const [s, act] = useActionState(fn, init)
```

<a id="eslint-react-dom-no-void-elements-with-children"></a>
### @eslint-react/dom-no-void-elements-with-children

Void elements such as input, img and br cannot have children. Fix: self-close the element and move the content beside it.

```tsx
// Before
<input>label</input>
// After
<Input aria-label="label" />
```

<a id="eslint-react-jsx-no-children-prop"></a>
### @eslint-react/jsx-no-children-prop

Passing children as a prop hides the content from JSX readers. Fix: nest the content between the opening and closing tags.

```tsx
// Before
<Card children={body} />
// After
<Card>{body}</Card>
```

<a id="eslint-react-jsx-no-children-prop-with-children"></a>
### @eslint-react/jsx-no-children-prop-with-children

The element has both a children prop and nested children; one is silently lost. Fix: keep only the nested children.

```tsx
// Before
<Card children={a}>{b}</Card>
// After
<Card>{b}</Card>
```

<a id="eslint-react-jsx-no-comment-textnodes"></a>
### @eslint-react/jsx-no-comment-textnodes

A // or /* comment inside JSX is rendered as visible text. Fix: wrap the comment in braces: {/* ... */}.

```tsx
// Before
<Card>// todo</Card>
// After
<Card>{/* todo */}</Card>
```

<a id="eslint-react-jsx-no-key-after-spread"></a>
### @eslint-react/jsx-no-key-after-spread

A key placed after a props spread can be overridden and hurts performance. Fix: put key before the spread.

```tsx
// Before
<Row {...props} key={id} />
// After
<Row key={id} {...props} />
```

<a id="eslint-react-jsx-no-leaked-dollar"></a>
### @eslint-react/jsx-no-leaked-dollar

A stray $ before an expression is rendered as text (template literal habit). Fix: remove the $.

```tsx
// Before
<Text>${total}</Text>
// After
<Text>{total}</Text>
```

<a id="eslint-react-jsx-no-leaked-semicolon"></a>
### @eslint-react/jsx-no-leaked-semicolon

A stray ; after JSX is rendered as text. Fix: remove the semicolon from inside the JSX.

```tsx
// Before
<Card>
  <Title />;
</Card>
// After
<Card>
  <Title />
</Card>
```

<a id="eslint-react-jsx-no-namespace"></a>
### @eslint-react/jsx-no-namespace

Namespaced JSX names (a:b) are not supported by React. Fix: use a plain component or camelCase attribute name.

```tsx
// Before
<svg:rect />
// After
<Rect />
```

<a id="eslint-react-jsx-no-useless-fragment"></a>
### @eslint-react/jsx-no-useless-fragment

This fragment wraps a single child or nothing and adds noise. Fix: return the child directly, or null.

```tsx
// Before
return <>{child}</>
// After
return child
```

<a id="eslint-react-naming-convention-context-name"></a>
### @eslint-react/naming-convention-context-name

Context names should end in Context so readers know what they are. Fix: rename to <Thing>Context.

```tsx
// Before
const Theme = createContext(null)
// After
const ThemeContext = createContext(null)
```

<a id="eslint-react-naming-convention-id-name"></a>
### @eslint-react/naming-convention-id-name

The value from useId should be named id (or end in Id). Fix: rename it, e.g. const id = useId().

```tsx
// Before
const field = useId()
// After
const fieldId = useId()
```

<a id="eslint-react-naming-convention-ref-name"></a>
### @eslint-react/naming-convention-ref-name

A useRef value should be named ref or end in Ref so reads of .current are obvious. Fix: rename it to <thing>Ref.

```tsx
// Before
const input = useRef(null)
// After
const inputRef = useRef(null)
```

<a id="eslint-react-no-access-state-in-setstate"></a>
### @eslint-react/no-access-state-in-setstate

Reading this.state inside setState can use a stale value. Fix: use the updater form setState((prev) => ...), or a function component with useState.

```tsx
// Before
this.setState({ n: this.state.n + 1 })
// After
setN((n) => n + 1)
```

<a id="eslint-react-no-array-index-key"></a>
### @eslint-react/no-array-index-key

An array index as key mixes up row state when items are added, removed or reordered. Fix: use a stable id from the data (record name, line id) as the key.

```tsx
// Before
items.map((item, i) => <Row key={i} item={item} />)
// After
items.map((item) => <Row key={item.name} item={item} />)
```

<a id="eslint-react-no-children-count"></a>
### @eslint-react/no-children-count

Children.count couples the component to how its children are written. Fix: pass the data as an array prop and count that.

```tsx
// Before
Children.count(children)
// After
items.length
```

<a id="eslint-react-no-children-for-each"></a>
### @eslint-react/no-children-for-each

Children.forEach makes the component depend on its children structure. Fix: pass the data as a prop and iterate it.

```tsx
// Before
Children.forEach(children, visit)
// After
items.forEach(visit)
```

<a id="eslint-react-no-children-map"></a>
### @eslint-react/no-children-map

Children.map rewrites children and breaks when they are wrapped. Fix: accept an array prop and render each item.

```tsx
// Before
Children.map(children, (c) => <Tab>{c}</Tab>)
// After
tabs.map((tab) => <Tab key={tab.id}>{tab.label}</Tab>)
```

<a id="eslint-react-no-children-only"></a>
### @eslint-react/no-children-only

Children.only throws when the child shape changes. Fix: accept the element as a named prop or render prop.

```tsx
// Before
Children.only(children)
// After
function Slot({ trigger }: { trigger: ReactNode })
```

<a id="eslint-react-no-children-to-array"></a>
### @eslint-react/no-children-to-array

Children.toArray makes the component depend on how its children are written. Fix: pass the data as an array prop.

```tsx
// Before
Children.toArray(children).slice(0, 3)
// After
items.slice(0, 3).map(render)
```

<a id="eslint-react-no-class-component"></a>
### @eslint-react/no-class-component

Class components are legacy in React 19. Fix: write a function component with hooks.

```tsx
// Before
class Panel extends Component {}
// After
function Panel() {}
```

<a id="eslint-react-no-clone-element"></a>
### @eslint-react/no-clone-element

cloneElement hides which props a child receives and breaks easily. Fix: pass the props explicitly, use context, or a render prop.

```tsx
// Before
cloneElement(child, { active })
// After
<Tab active={active} />
```

<a id="eslint-react-no-component-will-mount"></a>
### @eslint-react/no-component-will-mount

componentWillMount is removed legacy lifecycle API. Fix: use a function component; compute values during render.

```tsx
// Before
componentWillMount() {}
// After
const value = derive(props)
```

<a id="eslint-react-no-component-will-receive-props"></a>
### @eslint-react/no-component-will-receive-props

componentWillReceiveProps is removed legacy lifecycle API. Fix: derive the value during render, or reset with a key.

```tsx
// Before
componentWillReceiveProps(next) {}
// After
<Editor key={record.name} record={record} />
```

<a id="eslint-react-no-component-will-update"></a>
### @eslint-react/no-component-will-update

componentWillUpdate is removed legacy lifecycle API. Fix: use a function component and an event handler.

```tsx
// Before
componentWillUpdate() {}
// After
function onSave() {}
```

<a id="eslint-react-no-context-provider"></a>
### @eslint-react/no-context-provider

<Context.Provider> is the old React 18 syntax. Fix: render <Context value={...}> directly (React 19).

```tsx
// Before
<ThemeContext.Provider value={t}>
// After
<ThemeContext value={t}>
```

<a id="eslint-react-no-create-ref"></a>
### @eslint-react/no-create-ref

createRef in a function component makes a new ref every render. Fix: use useRef, or a ref callback.

```tsx
// Before
const ref = createRef()
// After
const ref = useRef(null)
```

<a id="eslint-react-no-direct-mutation-state"></a>
### @eslint-react/no-direct-mutation-state

Assigning this.state directly does not re-render and gets lost. Fix: call setState, or use useState in a function component.

```tsx
// Before
this.state.open = true
// After
setOpen(true)
```

<a id="eslint-react-no-duplicate-key"></a>
### @eslint-react/no-duplicate-key

Two siblings share a key, so React mixes up their state. Fix: give every sibling a unique, stable key.

```tsx
// Before
<A key="x" /><B key="x" />
// After
<A key="a" /><B key="b" />
```

<a id="eslint-react-no-forward-ref"></a>
### @eslint-react/no-forward-ref

forwardRef is not needed in React 19; ref is a normal prop. Fix: take ref from props.

```tsx
// Before
const Input = forwardRef((props, ref) => ...)
// After
function Input({ ref, ...props }: Props) {}
```

<a id="eslint-react-no-leaked-conditional-rendering"></a>
### @eslint-react/no-leaked-conditional-rendering

cond && <X /> renders a stray 0 or NaN when cond is a number. Fix: compare explicitly (count > 0 && ...) or use a ternary with null.

```tsx
// Before
{items.length && <List />}
// After
{items.length > 0 && <List />}
```

<a id="eslint-react-no-missing-context-display-name"></a>
### @eslint-react/no-missing-context-display-name

A context without displayName shows up as "Context" in DevTools. Fix: set Context.displayName after creating it.

```tsx
// Before
const CartContext = createContext(null)
// After
const CartContext = createContext(null)
CartContext.displayName = 'CartContext'
```

<a id="eslint-react-no-missing-key"></a>
### @eslint-react/no-missing-key

Elements rendered from a list need a key so React can track them. Fix: add key={item.id} using a stable id from the data.

```tsx
// Before
rows.map((row) => <Row row={row} />)
// After
rows.map((row) => <Row key={row.name} row={row} />)
```

<a id="eslint-react-no-misused-capture-owner-stack"></a>
### @eslint-react/no-misused-capture-owner-stack

captureOwnerStack only exists in development builds. Fix: guard the call with process.env.NODE_ENV !== 'production'.

```tsx
// Before
log(captureOwnerStack())
// After
if (import.meta.env.DEV) log(captureOwnerStack())
```

<a id="eslint-react-no-nested-component-definitions"></a>
### @eslint-react/no-nested-component-definitions

A component defined inside another is recreated on every render, losing its state and DOM. Fix: move it to module level and pass data as props.

```tsx
// Before
function List() { function Row() {} return <Row /> }
// After
function Row(props: RowProps) {}
function List() { return <Row /> }
```

<a id="eslint-react-no-nested-lazy-component-declarations"></a>
### @eslint-react/no-nested-lazy-component-declarations

lazy() inside a component creates a new component every render. Fix: declare the lazy component at module level.

```tsx
// Before
function Page() { const Chart = lazy(load) }
// After
const Chart = lazy(load)
function Page() {}
```

<a id="eslint-react-no-set-state-in-component-did-mount"></a>
### @eslint-react/no-set-state-in-component-did-mount

setState in componentDidMount causes an extra render. Fix: compute the initial value during render or in useState initialiser.

```tsx
// Before
componentDidMount() { this.setState({ ready: true }) }
// After
const [ready] = useState(true)
```

<a id="eslint-react-no-set-state-in-component-did-update"></a>
### @eslint-react/no-set-state-in-component-did-update

setState in componentDidUpdate causes extra renders and loops. Fix: derive the value during render or update it in the event handler.

```tsx
// Before
componentDidUpdate() { this.setState(...) }
// After
const total = sum(lines)
```

<a id="eslint-react-no-set-state-in-component-will-update"></a>
### @eslint-react/no-set-state-in-component-will-update

setState in componentWillUpdate is unsafe legacy code. Fix: use a function component and an event handler.

```tsx
// Before
componentWillUpdate() { this.setState(...) }
// After
function onChange() { setValue(v) }
```

<a id="eslint-react-no-unnecessary-use-prefix"></a>
### @eslint-react/no-unnecessary-use-prefix

A function named use... that calls no hooks is not a hook and confuses the rules. Fix: drop the use prefix.

```tsx
// Before
function useTotal(lines) { return sum(lines) }
// After
function total(lines) { return sum(lines) }
```

<a id="eslint-react-no-unsafe-component-will-mount"></a>
### @eslint-react/no-unsafe-component-will-mount

UNSAFE_componentWillMount is legacy and breaks concurrent rendering. Fix: use a function component.

```tsx
// Before
UNSAFE_componentWillMount() {}
// After
function Panel() {}
```

<a id="eslint-react-no-unsafe-component-will-receive-props"></a>
### @eslint-react/no-unsafe-component-will-receive-props

UNSAFE_componentWillReceiveProps is legacy and breaks concurrent rendering. Fix: derive during render or reset state with a key.

```tsx
// Before
UNSAFE_componentWillReceiveProps(next) {}
// After
<Form key={record.name} />
```

<a id="eslint-react-no-unsafe-component-will-update"></a>
### @eslint-react/no-unsafe-component-will-update

UNSAFE_componentWillUpdate is legacy and breaks concurrent rendering. Fix: use a function component and event handlers.

```tsx
// Before
UNSAFE_componentWillUpdate() {}
// After
function onSave() {}
```

<a id="eslint-react-no-unstable-context-value"></a>
### @eslint-react/no-unstable-context-value

A context value built inline is new every render, re-rendering every consumer. Fix: wrap the value in useMemo, or pass a stable store.

```tsx
// Before
<CartContext value={{ items, add }}>
// After
const value = useMemo(() => ({ items, add }), [items, add])
<CartContext value={value}>
```

<a id="eslint-react-no-unstable-default-props"></a>
### @eslint-react/no-unstable-default-props

A default prop object or array is recreated every render and breaks memoisation. Fix: hoist the default to a module-level constant.

```tsx
// Before
function List({ rows = [] }) {}
// After
const NO_ROWS: Row[] = []
function List({ rows = NO_ROWS }) {}
```

<a id="eslint-react-no-unused-class-component-members"></a>
### @eslint-react/no-unused-class-component-members

This class member is never used. Fix: delete it (and prefer function components).

```tsx
// Before
class A extends Component { helper() {} }
// After
function A() {}
```

<a id="eslint-react-no-unused-props"></a>
### @eslint-react/no-unused-props

This prop is declared but the component never reads it. Fix: remove it from the props type and from callers.

```tsx
// Before
function Row({ row }: { row: R; dense: boolean })
// After
function Row({ row }: { row: R })
```

<a id="eslint-react-no-unused-state"></a>
### @eslint-react/no-unused-state

This state field is never read. Fix: remove it.

```tsx
// Before
state = { open: false, unused: 1 }
// After
const [open, setOpen] = useState(false)
```

<a id="eslint-react-no-use-context"></a>
### @eslint-react/no-use-context

useContext is replaced by use() in React 19. Fix: call use(Context).

```tsx
// Before
const cart = useContext(CartContext)
// After
const cart = use(CartContext)
```

<a id="eslint-react-rsc-function-definition"></a>
### @eslint-react/rsc-function-definition

A server function is defined in a way React Server Components do not allow. Fix: make it an async function with "use server" at the top.

```tsx
// Before
const save = () => { 'use server' }
// After
async function save() { 'use server' }
```

<a id="eslint-react-use-state"></a>
### @eslint-react/use-state

useState should be destructured as [value, setValue]. Fix: destructure the pair and name the setter set<Value>.

```tsx
// Before
const open = useState(false)
// After
const [open, setOpen] = useState(false)
```

<a id="eslint-react-web-api-no-leaked-event-listener"></a>
### @eslint-react/web-api-no-leaked-event-listener

This event listener is never removed, so it leaks and fires after unmount. Fix: add it in a ref callback and return a cleanup that removes it, or use the event prop.

```tsx
// Before
window.addEventListener('resize', onResize)
// After
<Panel ref={(node) => { window.addEventListener('resize', onResize); return () => window.removeEventListener('resize', onResize) }} />
```

<a id="eslint-react-web-api-no-leaked-fetch"></a>
### @eslint-react/web-api-no-leaked-fetch

This fetch is not cancelled when the component unmounts. Fix: fetch with TanStack Query (it passes an AbortSignal).

```tsx
// Before
fetch(url).then(setData)
// After
const { data } = useQuery({ queryKey, queryFn: ({ signal }) => api.get<T>(url, {}, signal) })
```

<a id="eslint-react-web-api-no-leaked-intersection-observer"></a>
### @eslint-react/web-api-no-leaked-intersection-observer

This IntersectionObserver is never disconnected. Fix: create it in a ref callback and return () => observer.disconnect().

```tsx
// Before
new IntersectionObserver(cb).observe(el)
// After
ref={(el) => { const o = new IntersectionObserver(cb); o.observe(el); return () => o.disconnect() }}
```

<a id="eslint-react-web-api-no-leaked-interval"></a>
### @eslint-react/web-api-no-leaked-interval

This setInterval is never cleared and keeps running after unmount. Fix: clear it in the cleanup of the ref callback or subscription that starts it.

```tsx
// Before
setInterval(tick, 1000)
// After
const id = setInterval(tick, 1000)
return () => clearInterval(id)
```

<a id="eslint-react-web-api-no-leaked-resize-observer"></a>
### @eslint-react/web-api-no-leaked-resize-observer

This ResizeObserver is never disconnected. Fix: create it in a ref callback and return () => observer.disconnect().

```tsx
// Before
new ResizeObserver(cb).observe(el)
// After
ref={(el) => { const o = new ResizeObserver(cb); o.observe(el); return () => o.disconnect() }}
```

<a id="eslint-react-web-api-no-leaked-timeout"></a>
### @eslint-react/web-api-no-leaked-timeout

This setTimeout is never cleared and can fire after unmount. Fix: keep the id and clear it in the matching cleanup.

```tsx
// Before
setTimeout(close, 3000)
// After
const id = setTimeout(close, 3000)
return () => clearTimeout(id)
```

<a id="typescript-eslint-adjacent-overload-signatures"></a>
### @typescript-eslint/adjacent-overload-signatures

Overloads of one function are scattered, so the full signature is hard to read. Fix: keep every overload of a function next to each other.

```tsx
// Before
function f(a: string): void
function g(): void
function f(a: number): void
// After
function f(a: string): void
function f(a: number): void
function g(): void
```

<a id="typescript-eslint-array-type"></a>
### @typescript-eslint/array-type

Array types are written in two styles. Fix: write arrays as `T[]` (and `readonly T[]`), not `Array<T>`.

```tsx
// Before
const rows: Array<Row> = []
// After
const rows: Row[] = []
```

<a id="typescript-eslint-await-thenable"></a>
### @typescript-eslint/await-thenable

This awaits a value that is not a promise, so the await does nothing. Fix: remove the `await`, or await the promise the function actually returns.

```tsx
// Before
const total = await sum(lines)
// After
const total = sum(lines)
```

<a id="typescript-eslint-ban-ts-comment"></a>
### @typescript-eslint/ban-ts-comment

A @ts- comment switches off the type checker and hides real type errors. Fix: fix the type (narrow it, or parse the value); if unavoidable use `@ts-expect-error -- reason`.

```tsx
// Before
// @ts-ignore
row.total.toFixed(2)
// After
if (typeof row.total === 'number') row.total.toFixed(2)
```

<a id="typescript-eslint-ban-tslint-comment"></a>
### @typescript-eslint/ban-tslint-comment

TSLint comments do nothing: TSLint is not used. Fix: delete the `// tslint:` comment.

```tsx
// Before
// tslint:disable-next-line
const x = 1
// After
const x = 1
```

<a id="typescript-eslint-class-literal-property-style"></a>
### @typescript-eslint/class-literal-property-style

A getter only returns a literal, which reads like computed state. Fix: make it a `readonly` field.

```tsx
// Before
get kind() { return 'sale' }
// After
readonly kind = 'sale'
```

<a id="typescript-eslint-consistent-generic-constructors"></a>
### @typescript-eslint/consistent-generic-constructors

The generic type of this constructor is written on the variable instead of the constructor. Fix: put the type argument on the constructor.

```tsx
// Before
const byId: Map<string, Row> = new Map()
// After
const byId = new Map<string, Row>()
```

<a id="typescript-eslint-consistent-indexed-object-style"></a>
### @typescript-eslint/consistent-indexed-object-style

An index signature is written as an object type. Fix: use `Record<K, V>`.

```tsx
// Before
type Totals = { [key: string]: number }
// After
type Totals = Record<string, number>
```

<a id="typescript-eslint-consistent-type-assertions"></a>
### @typescript-eslint/consistent-type-assertions

This type assertion uses an unsafe or inconsistent form. Fix: use `as` only where unavoidable; prefer a typed variable, `satisfies`, or a parser.

```tsx
// Before
const row = <Row>data
// After
const row: Row = parseRow(data)
```

<a id="typescript-eslint-consistent-type-definitions"></a>
### @typescript-eslint/consistent-type-definitions

An object type is declared with `type` instead of `interface`. Fix: declare object shapes with `interface`.

```tsx
// Before
type Line = { id: string }
// After
interface Line { id: string }
```

<a id="typescript-eslint-consistent-type-imports"></a>
### @typescript-eslint/consistent-type-imports

A type is imported as a value, so the import survives into the bundle. Fix: use `import type { X }` (or `import { type X }`) for types.

```tsx
// Before
import { Row } from '@/lib/api/types'
// After
import type { Row } from '@/lib/api/types'
```

<a id="typescript-eslint-dot-notation"></a>
### @typescript-eslint/dot-notation

A known property is read with brackets and a string. Fix: use dot notation.

```tsx
// Before
row['name']
// After
row.name
```

<a id="typescript-eslint-no-array-constructor"></a>
### @typescript-eslint/no-array-constructor

`Array(...)` behaves differently with one number argument. Fix: use an array literal or `Array.from({ length })`.

```tsx
// Before
const items = new Array(1, 2)
// After
const items = [1, 2]
```

<a id="typescript-eslint-no-array-delete"></a>
### @typescript-eslint/no-array-delete

`delete` on an array leaves a hole and keeps its length. Fix: use `filter` (or `toSpliced`) to remove the item.

```tsx
// Before
delete lines[i]
// After
const next = lines.toSpliced(i, 1)
```

<a id="typescript-eslint-no-base-to-string"></a>
### @typescript-eslint/no-base-to-string

This object turns into "[object Object]" when made a string. Fix: format the field you mean, or `JSON.stringify` it.

```tsx
// Before
`Customer: ${customer}`
// After
`Customer: ${customer.name}`
```

<a id="typescript-eslint-no-confusing-non-null-assertion"></a>
### @typescript-eslint/no-confusing-non-null-assertion

A `!` next to `=`/`==` reads like a comparison operator. Fix: remove the `!` or wrap the expression in parentheses.

```tsx
// Before
a! == b
// After
(a!) == b  // better: narrow a first
```

<a id="typescript-eslint-no-confusing-void-expression"></a>
### @typescript-eslint/no-confusing-void-expression

A function that returns nothing is used as if it returned a value. Fix: call it as its own statement; wrap arrow bodies in braces.

```tsx
// Before
onClick={() => setOpen(true)}
// After
onClick={() => { setOpen(true) }}
```

<a id="typescript-eslint-no-deprecated"></a>
### @typescript-eslint/no-deprecated

This API is marked deprecated and will be removed. Fix: switch to the replacement named in its @deprecated note.

```tsx
// Before
element.addListener(fn)
// After
element.addEventListener('change', fn)
```

<a id="typescript-eslint-no-duplicate-enum-values"></a>
### @typescript-eslint/no-duplicate-enum-values

Two enum members share one value, so they cannot be told apart. Fix: give each member a unique value.

```tsx
// Before
enum S { A = 1, B = 1 }
// After
enum S { A = 1, B = 2 }
```

<a id="typescript-eslint-no-duplicate-type-constituents"></a>
### @typescript-eslint/no-duplicate-type-constituents

A union or intersection lists the same type twice. Fix: remove the duplicate.

```tsx
// Before
type Id = string | string
// After
type Id = string
```

<a id="typescript-eslint-no-dynamic-delete"></a>
### @typescript-eslint/no-dynamic-delete

Deleting a computed key mutates an object used like a map. Fix: use a `Map`, or build a new object without the key.

```tsx
// Before
delete draft[field]
// After
const { [field]: _removed, ...rest } = draft
```

<a id="typescript-eslint-no-empty-function"></a>
### @typescript-eslint/no-empty-function

An empty function hides missing behaviour. Fix: implement it, or pass `undefined` / a named `noop` from the library where a callback is optional.

```tsx
// Before
onChange={() => {}}
// After
onChange={undefined}
```

<a id="typescript-eslint-no-empty-object-type"></a>
### @typescript-eslint/no-empty-object-type

`{}` means "anything except null/undefined", not "empty object". Fix: use `object`, `Record<string, never>` or `unknown`.

```tsx
// Before
function f(props: {}) {}
// After
function f(props: Record<string, never>) {}
```

<a id="typescript-eslint-no-explicit-any"></a>
### @typescript-eslint/no-explicit-any

`any` switches off type checking, so wire values are assumed instead of checked. Fix: use the generated contract type for API data, or `unknown` plus a typed parser.

```tsx
// Before
const data: any = await api.get('/x')
// After
const data = await api.get<ContractType>('/x')
```

<a id="typescript-eslint-no-extra-non-null-assertion"></a>
### @typescript-eslint/no-extra-non-null-assertion

A value has two `!` assertions in a row. Fix: remove the extra `!` (and narrow the value instead).

```tsx
// Before
row!!.name
// After
row?.name
```

<a id="typescript-eslint-no-extraneous-class"></a>
### @typescript-eslint/no-extraneous-class

A class holds only static members, used as a namespace. Fix: export plain functions and constants from the module.

```tsx
// Before
class Money { static format() {} }
// After
export function formatMoney() {}
```

<a id="typescript-eslint-no-floating-promises"></a>
### @typescript-eslint/no-floating-promises

A promise is neither awaited nor handled, so its errors are lost. Fix: await it, return it, or `.catch` it; use TanStack Query mutations for server calls.

```tsx
// Before
save(doc)
// After
await save(doc)
```

<a id="typescript-eslint-no-for-in-array"></a>
### @typescript-eslint/no-for-in-array

`for...in` over an array walks string keys, not items. Fix: use `for...of` or an array method.

```tsx
// Before
for (const i in lines) total += lines[i].qty
// After
for (const line of lines) total += line.qty
```

<a id="typescript-eslint-no-implied-eval"></a>
### @typescript-eslint/no-implied-eval

A string is run as code. Fix: pass a function instead of a string.

```tsx
// Before
setTimeout('refresh()', 100)
// After
setTimeout(refresh, 100)
```

<a id="typescript-eslint-no-inferrable-types"></a>
### @typescript-eslint/no-inferrable-types

A type annotation repeats what the initial value already says. Fix: drop the annotation.

```tsx
// Before
const count: number = 0
// After
const count = 0
```

<a id="typescript-eslint-no-invalid-void-type"></a>
### @typescript-eslint/no-invalid-void-type

`void` is used as a value type, where it means nothing useful. Fix: use `undefined` for values; keep `void` for return types.

```tsx
// Before
let result: string | void
// After
let result: string | undefined
```

<a id="typescript-eslint-no-meaningless-void-operator"></a>
### @typescript-eslint/no-meaningless-void-operator

`void` is applied to something that is already undefined. Fix: remove the `void`.

```tsx
// Before
void log(msg)  // log returns void
// After
log(msg)
```

<a id="typescript-eslint-no-misused-new"></a>
### @typescript-eslint/no-misused-new

An interface or class declares `new`/`constructor` the wrong way. Fix: declare constructors only in classes; use a construct signature type for factories.

```tsx
// Before
interface Store { new (): Store }
// After
type StoreCtor = new () => Store
```

<a id="typescript-eslint-no-misused-promises"></a>
### @typescript-eslint/no-misused-promises

A promise is passed where a plain value or void callback is expected, so it is never awaited. Fix: handle the promise inside the handler, or use a TanStack Query mutation.

```tsx
// Before
onClick={async () => save()}
// After
onClick={() => { mutation.mutate() }}
```

<a id="typescript-eslint-no-misused-spread"></a>
### @typescript-eslint/no-misused-spread

This spread copies something it should not (a string into letters, a class instance without methods, a promise). Fix: spread arrays and plain objects only; copy the fields you need.

```tsx
// Before
const copy = { ...promise }
// After
const value = await promise
```

<a id="typescript-eslint-no-mixed-enums"></a>
### @typescript-eslint/no-mixed-enums

An enum mixes number and string members. Fix: use one member type (prefer a string union).

```tsx
// Before
enum S { A = 0, B = 'b' }
// After
type S = 'a' | 'b'
```

<a id="typescript-eslint-no-namespace"></a>
### @typescript-eslint/no-namespace

TypeScript namespaces are not modules and do not tree-shake. Fix: use ES module exports.

```tsx
// Before
namespace Till { export const x = 1 }
// After
export const x = 1
```

<a id="typescript-eslint-no-non-null-asserted-nullish-coalescing"></a>
### @typescript-eslint/no-non-null-asserted-nullish-coalescing

A `!` before `??` contradicts the fallback. Fix: remove the `!` and let `??` handle null.

```tsx
// Before
row!.name ?? ''
// After
row?.name ?? ''
```

<a id="typescript-eslint-no-non-null-asserted-optional-chain"></a>
### @typescript-eslint/no-non-null-asserted-optional-chain

A `!` after `?.` claims a value that may be missing is present. Fix: handle the undefined case instead of asserting.

```tsx
// Before
catalog?.queries!
// After
catalog?.queries ?? []
```

<a id="typescript-eslint-no-non-null-assertion"></a>
### @typescript-eslint/no-non-null-assertion

`!` claims a value is present without checking, which crashes when it is not. Fix: narrow with a check (`if`, `??`, early return) or a parser that reports the missing value.

```tsx
// Before
const id = params.get('id')!
// After
const id = params.get('id') ?? ''
```

<a id="typescript-eslint-no-redundant-type-constituents"></a>
### @typescript-eslint/no-redundant-type-constituents

A union member is swallowed by another (for example `string | any`). Fix: remove the redundant member, or replace `any`/`unknown` with the real type.

```tsx
// Before
type V = string | unknown
// After
type V = string
```

<a id="typescript-eslint-no-require-imports"></a>
### @typescript-eslint/no-require-imports

`require()` is not used in this ES module codebase. Fix: use `import`.

```tsx
// Before
const yaml = require('js-yaml')
// After
import yaml from 'js-yaml'
```

<a id="typescript-eslint-no-this-alias"></a>
### @typescript-eslint/no-this-alias

`this` is copied into a variable, usually to work around a callback. Fix: use an arrow function, or pass the value explicitly.

```tsx
// Before
const self = this
// After
items.map((item) => this.render(item))
```

<a id="typescript-eslint-no-unnecessary-boolean-literal-compare"></a>
### @typescript-eslint/no-unnecessary-boolean-literal-compare

A boolean is compared with `true`/`false`. Fix: use the boolean directly (or `!value`).

```tsx
// Before
if (isOpen === true)
// After
if (isOpen)
```

<a id="typescript-eslint-no-unnecessary-condition"></a>
### @typescript-eslint/no-unnecessary-condition

This condition is always true or always false for its type, so the check is dead or the type is wrong. Fix: remove the check, or fix the type if the value really can be missing (parse wire data instead of trusting it).

```tsx
// Before
if (lines) total(lines)  // lines: Line[]
// After
total(lines)
```

<a id="typescript-eslint-no-unnecessary-template-expression"></a>
### @typescript-eslint/no-unnecessary-template-expression

A template literal wraps a value that is already a string. Fix: use the value or a plain string.

```tsx
// Before
`${name}`
// After
name
```

<a id="typescript-eslint-no-unnecessary-type-arguments"></a>
### @typescript-eslint/no-unnecessary-type-arguments

A type argument repeats its default. Fix: drop the type argument.

```tsx
// Before
useState<undefined>(undefined)
// After
useState()
```

<a id="typescript-eslint-no-unnecessary-type-assertion"></a>
### @typescript-eslint/no-unnecessary-type-assertion

A type assertion does not change the type. Fix: remove the `as` / `!`.

```tsx
// Before
const name = row.name as string  // already string
// After
const name = row.name
```

<a id="typescript-eslint-no-unnecessary-type-constraint"></a>
### @typescript-eslint/no-unnecessary-type-constraint

A generic is constrained to `any`/`unknown`, which constrains nothing. Fix: remove the `extends`.

```tsx
// Before
function f<T extends unknown>(v: T) {}
// After
function f<T>(v: T) {}
```

<a id="typescript-eslint-no-unnecessary-type-conversion"></a>
### @typescript-eslint/no-unnecessary-type-conversion

A value is converted to the type it already has. Fix: remove the conversion.

```tsx
// Before
String(row.name)  // already string
// After
row.name
```

<a id="typescript-eslint-no-unnecessary-type-parameters"></a>
### @typescript-eslint/no-unnecessary-type-parameters

A type parameter is used only once, so it adds nothing. Fix: replace it with the concrete type or `unknown`.

```tsx
// Before
function log<T>(v: T): void
// After
function log(v: unknown): void
```

<a id="typescript-eslint-no-unsafe-argument"></a>
### @typescript-eslint/no-unsafe-argument

An `any` value is passed to a typed parameter, skipping the check. Fix: type the value with the generated contract type or parse it first.

```tsx
// Before
renderRow(response.data)  // any
// After
renderRow(parseRow(response.data))
```

<a id="typescript-eslint-no-unsafe-assignment"></a>
### @typescript-eslint/no-unsafe-assignment

An `any` value is assigned to a typed place, skipping the check. Fix: give the source a real type (contract type, `unknown` + parser).

```tsx
// Before
const row: Row = JSON.parse(text)
// After
const row = parseRow(JSON.parse(text) as unknown)
```

<a id="typescript-eslint-no-unsafe-call"></a>
### @typescript-eslint/no-unsafe-call

An `any` value is called as a function, which can crash at runtime. Fix: type the value first.

```tsx
// Before
(handler as any)()
// After
if (typeof handler === 'function') handler()
```

<a id="typescript-eslint-no-unsafe-declaration-merging"></a>
### @typescript-eslint/no-unsafe-declaration-merging

A class and interface with one name merge, hiding missing members. Fix: give them different names or use only the class.

```tsx
// Before
interface Cart {}
class Cart {}
// After
class Cart {}
```

<a id="typescript-eslint-no-unsafe-enum-comparison"></a>
### @typescript-eslint/no-unsafe-enum-comparison

An enum is compared with a raw value of another type. Fix: compare with the enum member.

```tsx
// Before
if (status === 'open')
// After
if (status === Status.Open)
```

<a id="typescript-eslint-no-unsafe-function-type"></a>
### @typescript-eslint/no-unsafe-function-type

The `Function` type accepts any call without checks. Fix: write the real signature.

```tsx
// Before
onDone: Function
// After
onDone: (id: string) => void
```

<a id="typescript-eslint-no-unsafe-member-access"></a>
### @typescript-eslint/no-unsafe-member-access

A property is read from an `any` value, so a wrong wire shape crashes later. Fix: use the generated contract type, or parse the value with a typed parser.

```tsx
// Before
response.data.total
// After
parseTotals(response).total
```

<a id="typescript-eslint-no-unsafe-return"></a>
### @typescript-eslint/no-unsafe-return

A function returns an `any` value, spreading unchecked data. Fix: return a typed value (contract type or parser result).

```tsx
// Before
return JSON.parse(text)
// After
return parseRow(JSON.parse(text) as unknown)
```

<a id="typescript-eslint-no-unsafe-unary-minus"></a>
### @typescript-eslint/no-unsafe-unary-minus

Unary minus is applied to a value that is not a number. Fix: convert with `Number()` (and check it) first.

```tsx
// Before
-amount  // string
// After
-Number(amount)
```

<a id="typescript-eslint-no-unused-expressions"></a>
### @typescript-eslint/no-unused-expressions

An expression is evaluated and thrown away, usually a missed call or assignment. Fix: call it, assign it, or delete it; use an `if` instead of `a && b()`.

```tsx
// Before
isOpen && close()
// After
if (isOpen) close()
```

<a id="typescript-eslint-no-unused-vars"></a>
### @typescript-eslint/no-unused-vars

A variable, import or parameter is never used. Fix: delete it (prefix a required unused parameter with `_`).

```tsx
// Before
import { format } from 'date-fns'
// After
// import removed
```

<a id="typescript-eslint-no-useless-constructor"></a>
### @typescript-eslint/no-useless-constructor

A constructor only repeats the default. Fix: delete the constructor.

```tsx
// Before
constructor() { super() }
// After
// no constructor
```

<a id="typescript-eslint-no-useless-default-assignment"></a>
### @typescript-eslint/no-useless-default-assignment

A default value can never be used because the value is never undefined. Fix: remove the default, or fix the type if it can be undefined.

```tsx
// Before
function f(name: string = '')  // always passed
// After
function f(name: string)
```

<a id="typescript-eslint-no-wrapper-object-types"></a>
### @typescript-eslint/no-wrapper-object-types

`String`/`Number`/`Boolean` wrapper types are used instead of primitives. Fix: use `string`, `number`, `boolean`.

```tsx
// Before
let label: String
// After
let label: string
```

<a id="typescript-eslint-non-nullable-type-assertion-style"></a>
### @typescript-eslint/non-nullable-type-assertion-style

A type assertion only removes null/undefined. Fix: narrow the value instead of asserting (check, `??`, early return).

```tsx
// Before
const row = maybe as Row
// After
if (!maybe) return null
```

<a id="typescript-eslint-only-throw-error"></a>
### @typescript-eslint/only-throw-error

A non-Error value is thrown, so the stack trace is lost. Fix: throw an `Error` (with `cause` when rethrowing).

```tsx
// Before
throw 'not found'
// After
throw new Error('not found')
```

<a id="typescript-eslint-prefer-as-const"></a>
### @typescript-eslint/prefer-as-const

A literal is repeated as its own type. Fix: use `as const`.

```tsx
// Before
const kind: 'sale' = 'sale'
// After
const kind = 'sale' as const
```

<a id="typescript-eslint-prefer-find"></a>
### @typescript-eslint/prefer-find

`filter(...)[0]` builds an array to read one item. Fix: use `find` (for catalog lookups, filter and require exactly one).

```tsx
// Before
rows.filter(isOpen)[0]
// After
rows.find(isOpen)
```

<a id="typescript-eslint-prefer-for-of"></a>
### @typescript-eslint/prefer-for-of

An index loop is used only to read each item. Fix: use `for...of`.

```tsx
// Before
for (let i = 0; i < lines.length; i++) use(lines[i])
// After
for (const line of lines) use(line)
```

<a id="typescript-eslint-prefer-function-type"></a>
### @typescript-eslint/prefer-function-type

An interface has only a call signature. Fix: write a function type.

```tsx
// Before
interface OnSave { (id: string): void }
// After
type OnSave = (id: string) => void
```

<a id="typescript-eslint-prefer-includes"></a>
### @typescript-eslint/prefer-includes

`indexOf(...) !== -1` is used to test membership. Fix: use `includes`.

```tsx
// Before
roles.indexOf('admin') !== -1
// After
roles.includes('admin')
```

<a id="typescript-eslint-prefer-literal-enum-member"></a>
### @typescript-eslint/prefer-literal-enum-member

An enum member is computed, so its value is hard to read. Fix: use literal values.

```tsx
// Before
enum S { A = 1 << n }
// After
enum S { A = 1 }
```

<a id="typescript-eslint-prefer-namespace-keyword"></a>
### @typescript-eslint/prefer-namespace-keyword

`module` is used to declare a namespace. Fix: use `declare module 'name'` for modules, otherwise ES modules.

```tsx
// Before
module Till {}
// After
export {}
```

<a id="typescript-eslint-prefer-nullish-coalescing"></a>
### @typescript-eslint/prefer-nullish-coalescing

`||` also replaces 0, '' and false, which are real values (a 0 stock or price). Fix: use `??` so only null/undefined fall back.

```tsx
// Before
const qty = line.qty || 1
// After
const qty = line.qty ?? 1
```

<a id="typescript-eslint-prefer-optional-chain"></a>
### @typescript-eslint/prefer-optional-chain

A chain of `&&` checks guards a property read. Fix: use optional chaining.

```tsx
// Before
row && row.customer && row.customer.name
// After
row?.customer?.name
```

<a id="typescript-eslint-prefer-promise-reject-errors"></a>
### @typescript-eslint/prefer-promise-reject-errors

A promise is rejected with a non-Error value. Fix: reject with an `Error`.

```tsx
// Before
reject('timeout')
// After
reject(new Error('timeout'))
```

<a id="typescript-eslint-prefer-reduce-type-parameter"></a>
### @typescript-eslint/prefer-reduce-type-parameter

The result type of `reduce` is set with an assertion. Fix: pass the type as `reduce<T>`.

```tsx
// Before
lines.reduce((a, l) => a, {} as Totals)
// After
lines.reduce<Totals>((a, l) => a, {})
```

<a id="typescript-eslint-prefer-regexp-exec"></a>
### @typescript-eslint/prefer-regexp-exec

`String#match` without the g flag is used to get one match. Fix: use `RegExp#exec`.

```tsx
// Before
text.match(/\d+/)
// After
/\d+/.exec(text)
```

<a id="typescript-eslint-prefer-return-this-type"></a>
### @typescript-eslint/prefer-return-this-type

A method returns `this` but declares the class type. Fix: declare the return type as `this`.

```tsx
// Before
setName(n: string): Builder { return this }
// After
setName(n: string): this { return this }
```

<a id="typescript-eslint-prefer-string-starts-ends-with"></a>
### @typescript-eslint/prefer-string-starts-ends-with

A prefix/suffix test is written by hand. Fix: use `startsWith` / `endsWith`.

```tsx
// Before
path.indexOf('/s/') === 0
// After
path.startsWith('/s/')
```

<a id="typescript-eslint-related-getter-setter-pairs"></a>
### @typescript-eslint/related-getter-setter-pairs

A getter returns a type the setter does not accept. Fix: make the getter type assignable to the setter type.

```tsx
// Before
get v(): string
set v(x: number)
// After
get v(): number
set v(x: number)
```

<a id="typescript-eslint-require-await"></a>
### @typescript-eslint/require-await

An async function never awaits, so it does not need to be async. Fix: remove `async` (return the value or the promise directly).

```tsx
// Before
async function total() { return 1 }
// After
function total() { return 1 }
```

<a id="typescript-eslint-restrict-plus-operands"></a>
### @typescript-eslint/restrict-plus-operands

`+` mixes types (string and number), so it may concatenate instead of add. Fix: convert both sides with `Number()`/`String()` first.

```tsx
// Before
const total = price + qty  // string + number
// After
const total = Number(price) + qty
```

<a id="typescript-eslint-restrict-template-expressions"></a>
### @typescript-eslint/restrict-template-expressions

A non-string value is put into a template string, so it may print "undefined" or "[object Object]". Fix: convert with `String(...)`, a formatter (money/date helpers), or pick the field.

```tsx
// Before
`Total: ${total}`  // number | undefined
// After
`Total: ${formatMoney(total ?? 0)}`
```

<a id="typescript-eslint-return-await"></a>
### @typescript-eslint/return-await

A returned promise is awaited (or not) inconsistently, which loses try/catch handling. Fix: inside try/catch use `return await`; elsewhere return the promise.

```tsx
// Before
try { return load() } catch {}
// After
try { return await load() } catch {}
```

<a id="typescript-eslint-switch-exhaustiveness-check"></a>
### @typescript-eslint/switch-exhaustiveness-check

This switch does not handle every member of the union, so a new value falls through silently. Fix: add the missing cases (or a `default` that reports the unknown value).

```tsx
// Before
switch (status) { case 'open': return 1 }
// After
switch (status) { case 'open': return 1
  case 'closed': return 0 }
```

<a id="typescript-eslint-triple-slash-reference"></a>
### @typescript-eslint/triple-slash-reference

A `/// <reference>` directive is used instead of an import. Fix: use `import` (or tsconfig `types`).

```tsx
// Before
/// <reference path="./types.d.ts" />
// After
import type { Row } from './types'
```

<a id="typescript-eslint-unbound-method"></a>
### @typescript-eslint/unbound-method

A method is passed without its object, so `this` is lost when it runs. Fix: pass an arrow function, or use a function that does not need `this`.

```tsx
// Before
onClick={store.reset}
// After
onClick={() => { store.reset() }}
```

<a id="typescript-eslint-unified-signatures"></a>
### @typescript-eslint/unified-signatures

Two overloads differ by one parameter type and could be one signature. Fix: merge them with a union or optional parameter.

```tsx
// Before
f(a: string): void
f(a: number): void
// After
f(a: string | number): void
```

<a id="typescript-eslint-use-unknown-in-catch-callback-variable"></a>
### @typescript-eslint/use-unknown-in-catch-callback-variable

A promise rejection callback types its error as `any`. Fix: type it as `unknown` and narrow it.

```tsx
// Before
.catch((err: any) => show(err.message))
// After
.catch((err: unknown) => show(String(err)))
```

<a id="complexity"></a>
### complexity

This function has too many branches to follow or test. Fix: split it into small named functions, or replace branch chains with a lookup table.

```tsx
// Before
function label(s) { if (a) … else if (b) … /* 16 paths */ }
// After
const LABELS = { a: …, b: … }
const label = (s) => LABELS[s]
```

<a id="eqeqeq"></a>
### eqeqeq

Loose equality (== / !=) converts types and hides wire-type bugs. Fix: use === / !==, and compare against null and undefined explicitly.

```tsx
// Before
if (count == "0")
// After
if (count === 0)
```

<a id="for-direction"></a>
### for-direction

This loop counter moves away from its end condition, so the loop never ends or never runs. Fix: make the update go toward the condition (i++ with <, i-- with >).

```tsx
// Before
for (let i = 0; i < n; i--) {}
// After
for (let i = 0; i < n; i++) {}
```

<a id="jsx-a11y-x-alt-text"></a>
### jsx-a11y-x/alt-text

This image has no alt text for screen readers. Fix: add alt describing the image, or alt="" if it is decorative.

```tsx
// Before
<img src={logo} />
// After
<img src={logo} alt="Company logo" />
```

<a id="jsx-a11y-x-anchor-has-content"></a>
### jsx-a11y-x/anchor-has-content

This link has no text, so screen readers announce nothing. Fix: add visible text or aria-label.

```tsx
// Before
<a href={url} />
// After
<a href={url}>Open record</a>
```

<a id="jsx-a11y-x-anchor-is-valid"></a>
### jsx-a11y-x/anchor-is-valid

This link has no real destination; it acts like a button. Fix: give it a real href (Router Link), or use the library Button for actions.

```tsx
// Before
<a href="#" onClick={open}>Open</a>
// After
<Button type="button" onClick={open}>Open</Button>
```

<a id="jsx-a11y-x-aria-activedescendant-has-tabindex"></a>
### jsx-a11y-x/aria-activedescendant-has-tabindex

An element with aria-activedescendant must be focusable. Fix: add tabIndex={0}, or use the library Combobox.

```tsx
// Before
<div aria-activedescendant={id} />
// After
<div aria-activedescendant={id} tabIndex={0} />
```

<a id="jsx-a11y-x-aria-props"></a>
### jsx-a11y-x/aria-props

This aria-* attribute does not exist. Fix: use a valid ARIA attribute name.

```tsx
// Before
<div aria-lable="x" />
// After
<div aria-label="x" />
```

<a id="jsx-a11y-x-aria-proptypes"></a>
### jsx-a11y-x/aria-proptypes

This ARIA attribute has a value of the wrong type. Fix: use a value allowed by the ARIA spec (e.g. true/false).

```tsx
// Before
<div aria-hidden="yes" />
// After
<div aria-hidden="true" />
```

<a id="jsx-a11y-x-aria-role"></a>
### jsx-a11y-x/aria-role

This role is not a valid ARIA role. Fix: use a real ARIA role or the matching library component.

```tsx
// Before
<div role="datepicker" />
// After
<DatePicker />
```

<a id="jsx-a11y-x-aria-unsupported-elements"></a>
### jsx-a11y-x/aria-unsupported-elements

This element does not support ARIA roles or attributes. Fix: remove role/aria-* from it.

```tsx
// Before
<meta aria-hidden="true" />
// After
<meta />
```

<a id="jsx-a11y-x-autocomplete-valid"></a>
### jsx-a11y-x/autocomplete-valid

The autocomplete value is not a valid token. Fix: use a standard token such as email, name, current-password.

```tsx
// Before
<input autoComplete="mail" />
// After
<Input autoComplete="email" />
```

<a id="jsx-a11y-x-click-events-have-key-events"></a>
### jsx-a11y-x/click-events-have-key-events

This element reacts to clicks but not to the keyboard. Fix: use the library Button (or IconButton), which handles both.

```tsx
// Before
<div onClick={open}>Open</div>
// After
<Button type="button" onClick={open}>Open</Button>
```

<a id="jsx-a11y-x-heading-has-content"></a>
### jsx-a11y-x/heading-has-content

This heading is empty for screen readers. Fix: give the heading text content.

```tsx
// Before
<h2 />
// After
<h2>Sales</h2>
```

<a id="jsx-a11y-x-html-has-lang"></a>
### jsx-a11y-x/html-has-lang

The html element has no lang attribute. Fix: add lang, e.g. lang="en".

```tsx
// Before
<html>
// After
<html lang="en">
```

<a id="jsx-a11y-x-iframe-has-title"></a>
### jsx-a11y-x/iframe-has-title

This iframe has no title for screen readers. Fix: add a title that describes the content.

```tsx
// Before
<iframe src={url} />
// After
<iframe src={url} title="Receipt preview" />
```

<a id="jsx-a11y-x-img-redundant-alt"></a>
### jsx-a11y-x/img-redundant-alt

Alt text should not say "image" or "picture"; screen readers already do. Fix: describe what the image shows.

```tsx
// Before
<img alt="image of logo" />
// After
<img alt="Company logo" />
```

<a id="jsx-a11y-x-interactive-supports-focus"></a>
### jsx-a11y-x/interactive-supports-focus

This element has an interactive role but cannot be reached by keyboard. Fix: use the library Button, or add tabIndex={0}.

```tsx
// Before
<div role="button" onClick={go} />
// After
<Button type="button" onClick={go} />
```

<a id="jsx-a11y-x-label-has-associated-control"></a>
### jsx-a11y-x/label-has-associated-control

This label is not connected to a form control. Fix: use the library Field/Label with htmlFor matching the control id.

```tsx
// Before
<label>Name</label><input />
// After
<Label htmlFor={id}>Name</Label><Input id={id} />
```

<a id="jsx-a11y-x-media-has-caption"></a>
### jsx-a11y-x/media-has-caption

Audio or video has no captions track. Fix: add <track kind="captions" />.

```tsx
// Before
<video src={url} />
// After
<video src={url}><track kind="captions" src={vtt} /></video>
```

<a id="jsx-a11y-x-mouse-events-have-key-events"></a>
### jsx-a11y-x/mouse-events-have-key-events

Mouse-over/out behaviour has no keyboard equivalent. Fix: add onFocus/onBlur alongside onMouseOver/onMouseOut, or use the library Tooltip.

```tsx
// Before
<span onMouseOver={show} />
// After
<Tooltip content={tip}><span /></Tooltip>
```

<a id="jsx-a11y-x-no-access-key"></a>
### jsx-a11y-x/no-access-key

accessKey clashes with screen reader and browser shortcuts. Fix: remove accessKey; use the app keyboard shortcuts instead.

```tsx
// Before
<button accessKey="s" />
// After
<Button />
```

<a id="jsx-a11y-x-no-autofocus"></a>
### jsx-a11y-x/no-autofocus

autoFocus moves focus unexpectedly and disorients screen reader users. Fix: focus from the event that opened the view, or let the library Dialog manage focus.

```tsx
// Before
<input autoFocus />
// After
<Dialog initialFocus={inputRef}><Input ref={inputRef} /></Dialog>
```

<a id="jsx-a11y-x-no-distracting-elements"></a>
### jsx-a11y-x/no-distracting-elements

marquee and blink are distracting and inaccessible. Fix: remove them.

```tsx
// Before
<marquee>Sale</marquee>
// After
<Text>Sale</Text>
```

<a id="jsx-a11y-x-no-interactive-element-to-noninteractive-role"></a>
### jsx-a11y-x/no-interactive-element-to-noninteractive-role

An interactive element is given a non-interactive role. Fix: drop the role, or use a non-interactive element.

```tsx
// Before
<button role="img" />
// After
<Button />
```

<a id="jsx-a11y-x-no-noninteractive-element-interactions"></a>
### jsx-a11y-x/no-noninteractive-element-interactions

A non-interactive element has click or key handlers. Fix: use the library Button for actions.

```tsx
// Before
<li onClick={pick}>A</li>
// After
<li><Button type="button" onClick={pick}>A</Button></li>
```

<a id="jsx-a11y-x-no-noninteractive-element-to-interactive-role"></a>
### jsx-a11y-x/no-noninteractive-element-to-interactive-role

A non-interactive element is given an interactive role. Fix: use the real interactive element or library component.

```tsx
// Before
<li role="button" />
// After
<Button />
```

<a id="jsx-a11y-x-no-noninteractive-tabindex"></a>
### jsx-a11y-x/no-noninteractive-tabindex

tabIndex on a non-interactive element adds a useless tab stop. Fix: remove tabIndex, or make it a real control.

```tsx
// Before
<div tabIndex={0}>Info</div>
// After
<div>Info</div>
```

<a id="jsx-a11y-x-no-redundant-roles"></a>
### jsx-a11y-x/no-redundant-roles

This role repeats the element's built-in role. Fix: remove the role attribute.

```tsx
// Before
<button role="button" />
// After
<Button />
```

<a id="jsx-a11y-x-no-static-element-interactions"></a>
### jsx-a11y-x/no-static-element-interactions

A div or span has event handlers but no role, so it is invisible to assistive tech. Fix: use the library Button/IconButton for actions.

```tsx
// Before
<div onClick={close} />
// After
<IconButton label="Close" onClick={close} />
```

<a id="jsx-a11y-x-role-has-required-aria-props"></a>
### jsx-a11y-x/role-has-required-aria-props

This role needs ARIA attributes it does not have. Fix: add the required attributes (e.g. aria-checked for checkbox), or use the library component.

```tsx
// Before
<div role="checkbox" />
// After
<Checkbox checked={on} />
```

<a id="jsx-a11y-x-role-supports-aria-props"></a>
### jsx-a11y-x/role-supports-aria-props

This ARIA attribute is not supported by the element's role. Fix: remove it or change the role.

```tsx
// Before
<a href="/" aria-checked />
// After
<a href="/" />
```

<a id="jsx-a11y-x-scope"></a>
### jsx-a11y-x/scope

scope is only valid on th elements. Fix: move scope to a th, or use the library Table header.

```tsx
// Before
<td scope="col" />
// After
<th scope="col" />
```

<a id="jsx-a11y-x-tabindex-no-positive"></a>
### jsx-a11y-x/tabindex-no-positive

A positive tabIndex breaks the natural tab order. Fix: use tabIndex={0} or -1 and order the markup instead.

```tsx
// Before
<Input tabIndex={3} />
// After
<Input />
```

<a id="max-depth"></a>
### max-depth

Blocks are nested more than 4 levels deep. Fix: return early, or extract the inner block into a named function.

```tsx
// Before
if (a) { if (b) { for (…) { if (c) { if (d) {} } } } }
// After
if (!a || !b) return
for (…) handleRow(row)
```

<a id="max-lines"></a>
### max-lines

This file is over 400 lines and holds too much. Fix: move each component, hook or model into its own file next to this one.

```tsx
// Before
// RecordPanel.tsx: 700 lines
// After
// RecordPanel.tsx + record-panel-model.ts + RecordPanelHeader.tsx
```

<a id="max-lines-per-function"></a>
### max-lines-per-function

This function or component is over 150 lines. Fix: extract named child components from the JSX and pure helpers (a *-model.ts) from the logic.

```tsx
// Before
function Till() { /* 300 lines */ }
// After
function Till() { return <TillLayout cart={<Cart />} totals={<Totals />} /> }
```

<a id="max-nested-callbacks"></a>
### max-nested-callbacks

Callbacks are nested more than 4 deep. Fix: name the inner callbacks as functions, or use async/await.

```tsx
// Before
a(() => b(() => c(() => d(() => e()))))
// After
const onRow = (row) => …
a(() => rows.map(onRow))
```

<a id="max-params"></a>
### max-params

This function takes more than 4 parameters, so call sites are easy to get wrong. Fix: take one options object with named fields.

```tsx
// Before
save(doctype, name, doc, actor, notify)
// After
save({ doctype, name, doc, actor, notify })
```

<a id="no-async-promise-executor"></a>
### no-async-promise-executor

An async Promise executor swallows thrown errors. Fix: write an async function instead of new Promise(async …).

```tsx
// Before
new Promise(async (resolve) => resolve(await load()))
// After
const run = async () => load()
```

<a id="no-case-declarations"></a>
### no-case-declarations

A let/const/function in a case leaks into the other cases. Fix: wrap the case body in braces, or extract it into a function.

```tsx
// Before
case 'a':
  const x = 1
// After
case 'a': {
  const x = 1
  break
}
```

<a id="no-compare-neg-zero"></a>
### no-compare-neg-zero

Comparing with -0 also matches +0. Fix: use Object.is(x, -0).

```tsx
// Before
if (x === -0)
// After
if (Object.is(x, -0))
```

<a id="no-cond-assign"></a>
### no-cond-assign

An assignment inside a condition is usually a mistyped comparison. Fix: compare with ===, or assign on its own line first.

```tsx
// Before
if (user = current)
// After
if (user === current)
```

<a id="no-console"></a>
### no-console

console.log is debug output that ships to users. Fix: remove it; use console.warn/console.error only for real problems, or show a toast.

```tsx
// Before
console.log('cart', cart)
// After
console.error('Cart failed to load', error)
```

<a id="no-constant-binary-expression"></a>
### no-constant-binary-expression

This expression always has the same result, so a check is missing. Fix: fix the operator precedence or compare the value you meant.

```tsx
// Before
const a = value ?? "x" || "y"
// After
const a = value ?? ("x" || "y")
```

<a id="no-constant-condition"></a>
### no-constant-condition

This condition is always true or always false. Fix: test a real value, or delete the dead branch.

```tsx
// Before
if (true) {}
// After
if (isReady) {}
```

<a id="no-control-regex"></a>
### no-control-regex

A control character in a regex is almost always a mistake. Fix: remove it, or match it through a named, tested pattern.

```tsx
// Before
/\x0C/
// After
/\f/
```

<a id="no-debugger"></a>
### no-debugger

A debugger statement stops the app for every user. Fix: delete it before committing.

```tsx
// Before
debugger
// After
// removed
```

<a id="no-delete-var"></a>
### no-delete-var

Variables cannot be deleted. Fix: set the variable to undefined or let it go out of scope.

```tsx
// Before
delete x
// After
x = undefined
```

<a id="no-dupe-else-if"></a>
### no-dupe-else-if

This else-if repeats an earlier condition, so it never runs. Fix: remove it or test the condition you meant.

```tsx
// Before
if (a) … else if (a) …
// After
if (a) … else if (b) …
```

<a id="no-duplicate-case"></a>
### no-duplicate-case

Two switch cases have the same value; the second never runs. Fix: remove or correct the duplicate case.

```tsx
// Before
case 'a': … case 'a':
// After
case 'a': … case 'b':
```

<a id="no-else-return"></a>
### no-else-return

An else after return adds nesting for nothing. Fix: drop the else and return early.

```tsx
// Before
if (a) { return 1 } else { return 2 }
// After
if (a) return 1
return 2
```

<a id="no-empty"></a>
### no-empty

An empty block hides a missing handler or a swallowed error. Fix: handle the case, or add a comment saying why nothing happens.

```tsx
// Before
try { save() } catch {}
// After
try { save() } catch { /* storage full: draft is optional */ }
```

<a id="no-empty-character-class"></a>
### no-empty-character-class

An empty character class [] never matches. Fix: put the characters in the class, or remove it.

```tsx
// Before
/^abc[]/
// After
/^abc[a-z]/
```

<a id="no-empty-pattern"></a>
### no-empty-pattern

An empty destructuring pattern binds nothing. Fix: name the fields you need, or remove the pattern.

```tsx
// Before
const {} = props
// After
const { title } = props
```

<a id="no-empty-static-block"></a>
### no-empty-static-block

An empty static block does nothing. Fix: remove it.

```tsx
// Before
class A { static {} }
// After
class A {}
```

<a id="no-ex-assign"></a>
### no-ex-assign

Reassigning the caught error loses the original. Fix: store the new value in a new variable.

```tsx
// Before
catch (e) { e = new Error() }
// After
catch (e) { const wrapped = new Error("x", { cause: e }) }
```

<a id="no-extra-boolean-cast"></a>
### no-extra-boolean-cast

This value is already used as a boolean, so the cast is noise. Fix: remove the !! or Boolean().

```tsx
// Before
if (!!items.length)
// After
if (items.length > 0)
```

<a id="no-fallthrough"></a>
### no-fallthrough

This case falls through into the next one, which is usually a missing break. Fix: add break/return, or a // falls through comment when intended.

```tsx
// Before
case 'a': run()
case 'b':
// After
case 'a': run(); break
case 'b':
```

<a id="no-global-assign"></a>
### no-global-assign

Assigning to a built-in global breaks every caller. Fix: use a local variable instead.

```tsx
// Before
window = {}
// After
const view = {}
```

<a id="no-implicit-coercion"></a>
### no-implicit-coercion

Short-hand coercion (!!x, +x, "" + x) hides the conversion. Fix: convert explicitly with Boolean(x), Number(x) or String(x).

```tsx
// Before
const n = +input
// After
const n = Number(input)
```

<a id="no-invalid-regexp"></a>
### no-invalid-regexp

This regular expression is invalid and throws at runtime. Fix: fix the pattern or flags.

```tsx
// Before
new RegExp('[')
// After
new RegExp('\\[')
```

<a id="no-irregular-whitespace"></a>
### no-irregular-whitespace

An invisible non-standard space is in the source. Fix: replace it with a normal space, or write it as an escape like \u00A0.

```tsx
// Before
const a = 'x y' // NBSP
// After
const a = 'x\u00A0y'
```

<a id="no-loss-of-precision"></a>
### no-loss-of-precision

This number literal cannot be stored exactly and silently changes. Fix: use a string or BigInt for large values, or fewer digits.

```tsx
// Before
const id = 9007199254740993
// After
const id = '9007199254740993'
```

<a id="no-misleading-character-class"></a>
### no-misleading-character-class

This character class splits a multi-code-point character (emoji, accents). Fix: use the u flag or match the sequence with alternation.

```tsx
// Before
/^[👍]$/
// After
/^👍$/u
```

<a id="no-nested-ternary"></a>
### no-nested-ternary

A nested ternary is hard to read. Fix: use if/return in a small function, or a lookup object.

```tsx
// Before
a ? x : b ? y : z
// After
function pick() { if (a) return x
  return b ? y : z }
```

<a id="no-nonoctal-decimal-escape"></a>
### no-nonoctal-decimal-escape

\8 and \9 escapes are legacy and mean just 8 and 9. Fix: write the digit directly.

```tsx
// Before
'\8'
// After
'8'
```

<a id="no-octal"></a>
### no-octal

A leading-zero number is a legacy octal literal. Fix: use 0o prefix or remove the leading zero.

```tsx
// Before
const mode = 071
// After
const mode = 0o71
```

<a id="no-param-reassign"></a>
### no-param-reassign

Changing a parameter (or its fields) mutates the caller's data; with props or state it breaks React. Fix: copy into a new variable or object and return it.

```tsx
// Before
function add(cart, line) { cart.lines.push(line) }
// After
function add(cart, line) { return { ...cart, lines: [...cart.lines, line] } }
```

<a id="no-prototype-builtins"></a>
### no-prototype-builtins

Calling hasOwnProperty on the object fails for objects without a prototype. Fix: use Object.hasOwn(obj, key).

```tsx
// Before
obj.hasOwnProperty(key)
// After
Object.hasOwn(obj, key)
```

<a id="no-regex-spaces"></a>
### no-regex-spaces

Several literal spaces in a regex are hard to count. Fix: use a quantifier like / {3}/.

```tsx
// Before
/a   b/
// After
/a {3}b/
```

<a id="no-restricted-globals"></a>
### no-restricted-globals

localStorage/sessionStorage is used directly and throws in private windows or when storage is blocked. Fix: use readLocalValue/writeLocalValue or readSessionValue/writeSessionValue from src/lib/browser-storage.ts.

```tsx
// Before
localStorage.getItem('cart')
// After
readLocalValue('cart')
```

<a id="no-restricted-imports"></a>
### no-restricted-imports

useEffect, useLayoutEffect and useInsertionEffect are banned in Studio: they re-sync state after render and cause stale data. Fix: derive the value during render, move it into the event handler, use TanStack Query for data, useSyncExternalStore for subscriptions, a key to reset state, or a ref callback for the DOM.

```tsx
// Before
import { useEffect } from 'react'
useEffect(() => setTotal(a + b), [a, b])
// After
const total = a + b
```

<a id="no-restricted-properties"></a>
### no-restricted-properties

window.localStorage/window.sessionStorage is used directly and throws when storage is blocked. Fix: use the helpers in src/lib/browser-storage.ts.

```tsx
// Before
window.sessionStorage.setItem('k', v)
// After
writeSessionValue('k', v)
```

<a id="no-restricted-syntax"></a>
### no-restricted-syntax

An effect hook is called (directly or as React.useEffect); effects are banned in Studio. Fix: derive during render, use the event handler, TanStack Query, useSyncExternalStore, a key, or a ref callback.

```tsx
// Before
React.useEffect(() => { inputRef.current?.focus() }, [])
// After
<Input ref={(node) => node?.focus()} />
```

<a id="no-self-assign"></a>
### no-self-assign

Assigning a value to itself does nothing. Fix: remove it or assign the value you meant.

```tsx
// Before
x = x
// After
x = next
```

<a id="no-shadow-restricted-names"></a>
### no-shadow-restricted-names

This name shadows a built-in like undefined or NaN. Fix: rename the variable.

```tsx
// Before
const undefined = 1
// After
const fallback = 1
```

<a id="no-sparse-arrays"></a>
### no-sparse-arrays

An array with an empty slot (,,) is usually a typo. Fix: remove the extra comma or write undefined.

```tsx
// Before
[1,,2]
// After
[1, 2]
```

<a id="no-unassigned-vars"></a>
### no-unassigned-vars

This variable is declared but never assigned, so it is always undefined. Fix: assign it or remove it.

```tsx
// Before
let total
return total
// After
const total = sum(lines)
return total
```

<a id="no-unexpected-multiline"></a>
### no-unexpected-multiline

A line break here joins two lines into one expression. Fix: add a semicolon or move the bracket to the same line.

```tsx
// Before
const a = b
(c || d).run()
// After
const a = b;
(c || d).run()
```

<a id="no-unsafe-finally"></a>
### no-unsafe-finally

return/throw in finally overrides the try result and hides errors. Fix: move the return out of finally.

```tsx
// Before
try { return a() } finally { return b }
// After
try { return a() } finally { cleanup() }
```

<a id="no-unsafe-optional-chaining"></a>
### no-unsafe-optional-chaining

Using an optional chain where undefined is not allowed throws. Fix: provide a default with ?? or check first.

```tsx
// Before
const n = (obj?.count) + 1
// After
const n = (obj?.count ?? 0) + 1
```

<a id="no-unused-labels"></a>
### no-unused-labels

This label is never used. Fix: remove it.

```tsx
// Before
outer: for (…) {}
// After
for (…) {}
```

<a id="no-unused-private-class-members"></a>
### no-unused-private-class-members

This private class member is never used. Fix: remove it.

```tsx
// Before
class A { #old = 1 }
// After
class A {}
```

<a id="no-useless-assignment"></a>
### no-useless-assignment

This value is assigned and then overwritten before it is read. Fix: remove the first assignment.

```tsx
// Before
let a = 1
a = 2
use(a)
// After
const a = 2
use(a)
```

<a id="no-useless-backreference"></a>
### no-useless-backreference

This regex backreference can never match anything. Fix: reference a group that has matched at that point, or remove it.

```tsx
// Before
/(a)|\1b/
// After
/(a)\1/
```

<a id="no-useless-catch"></a>
### no-useless-catch

A catch that only rethrows adds nothing. Fix: remove the try/catch, or handle the error.

```tsx
// Before
try { a() } catch (e) { throw e }
// After
a()
```

<a id="no-useless-escape"></a>
### no-useless-escape

This backslash escapes a character that needs no escaping. Fix: remove the backslash.

```tsx
// Before
'\a'
// After
'a'
```

<a id="no-var"></a>
### no-var

var is function-scoped and hoisted, which causes surprises. Fix: use const, or let when it is reassigned.

```tsx
// Before
var total = 0
// After
const total = 0
```

<a id="object-shorthand"></a>
### object-shorthand

The long form { name: name } repeats the name. Fix: use the shorthand { name } and method syntax.

```tsx
// Before
{ name: name, run: function () {} }
// After
{ name, run() {} }
```

<a id="prefer-const"></a>
### prefer-const

This variable is never reassigned. Fix: declare it with const.

```tsx
// Before
let total = sum(lines)
// After
const total = sum(lines)
```

<a id="prefer-rest-params"></a>
### prefer-rest-params

arguments is untyped and array-like. Fix: use rest parameters (...args).

```tsx
// Before
function f() { return arguments[0] }
// After
function f(...args) { return args[0] }
```

<a id="prefer-spread"></a>
### prefer-spread

.apply() is harder to read than spread. Fix: use spread syntax.

```tsx
// Before
Math.max.apply(null, values)
// After
Math.max(...values)
```

<a id="preserve-caught-error"></a>
### preserve-caught-error

This rethrown error drops the original cause. Fix: pass { cause: error } to the new Error.

```tsx
// Before
catch (e) { throw new Error('Save failed') }
// After
catch (e) { throw new Error('Save failed', { cause: e }) }
```

<a id="react-hooks-capitalized-calls"></a>
### react-hooks/capitalized-calls

A component is called as a function; React cannot track its state. Fix: render it as JSX: <Row /> not Row().

```tsx
// Before
{Row({ row })}
// After
<Row row={row} />
```

<a id="react-hooks-component-hook-factories"></a>
### react-hooks/component-hook-factories

A component or hook is created by a factory function, so it changes identity. Fix: define components and hooks at module level and pass options as arguments.

```tsx
// Before
const useThing = makeHook(cfg)
// After
function useThing(cfg: Cfg) {}
```

<a id="react-hooks-config"></a>
### react-hooks/config

The React Compiler configuration is invalid. Fix: correct the compiler options in the lint/Vite config.

```tsx
// Before
compilationMode: 'everything'
// After
compilationMode: 'infer'
```

<a id="react-hooks-error-boundaries"></a>
### react-hooks/error-boundaries

try/catch around JSX does not catch errors thrown while rendering children. Fix: wrap the subtree in an error boundary (route errorComponent).

```tsx
// Before
try { return <Chart /> } catch { return null }
// After
<ErrorBoundary fallback={<Alert />}><Chart /></ErrorBoundary>
```

<a id="react-hooks-exhaustive-deps"></a>
### react-hooks/exhaustive-deps

This hook's dependency list does not match the values it uses, so it reads stale data. Fix: list every value used, or move the logic out of the hook (derive during render).

```tsx
// Before
useMemo(() => total(lines), [])
// After
useMemo(() => total(lines), [lines])
```

<a id="react-hooks-exhaustive-effect-dependencies"></a>
### react-hooks/exhaustive-effect-dependencies

An effect's dependencies are incomplete or extra, so it re-syncs wrongly. Fix: remove the effect (Studio bans them): derive during render or move it to the event handler.

```tsx
// Before
useEffect(() => setTotal(sum(lines)), [])
// After
const total = sum(lines)
```

<a id="react-hooks-fbt"></a>
### react-hooks/fbt

fbt is used in a way the React Compiler cannot handle. Fix: Studio does not use fbt; remove it.

```tsx
// Before
<fbt desc="x">Hi</fbt>
// After
Hi
```

<a id="react-hooks-gating"></a>
### react-hooks/gating

The React Compiler gating configuration is invalid. Fix: correct the gating option in the compiler config.

```tsx
// Before
gating: {}
// After
gating: { source: 'flags', importSpecifierName: 'isOn' }
```

<a id="react-hooks-globals"></a>
### react-hooks/globals

Render mutates a global value, so the result depends on render order. Fix: keep the value in state or a store and change it in an event handler.

```tsx
// Before
counter++ // during render
// After
onClick={() => setCount((n) => n + 1)}
```

<a id="react-hooks-hooks"></a>
### react-hooks/hooks

A hook is called conditionally, in a loop or outside a component. Fix: call hooks at the top level of a component or custom hook.

```tsx
// Before
if (open) useQuery(opts)
// After
useQuery({ ...opts, enabled: open })
```

<a id="react-hooks-immutability"></a>
### react-hooks/immutability

Props, state or a hook result is mutated in place, so React does not see the change. Fix: create a new object or array and set it.

```tsx
// Before
lines.push(line)
// After
setLines([...lines, line])
```

<a id="react-hooks-incompatible-library"></a>
### react-hooks/incompatible-library

This library returns values the React Compiler cannot memoise safely. Fix: wrap the library in a component under src/components/ui and keep its values out of memo deps.

```tsx
// Before
const table = useReactTable(opts) // in feature code
// After
<DataTable rows={rows} columns={columns} />
```

<a id="react-hooks-invariant"></a>
### react-hooks/invariant

The React Compiler hit an internal invariant on this code. Fix: simplify the code (split the component); report it if it persists.

```tsx
// Before
function Huge() { /* deeply nested logic */ }
// After
function Part() {}
function Huge() { return <Part /> }
```

<a id="react-hooks-memo-dependencies"></a>
### react-hooks/memo-dependencies

useMemo/useCallback dependencies are missing or extra, so the value is stale or recomputed. Fix: list exactly the values used.

```tsx
// Before
useCallback(() => save(id), [])
// After
useCallback(() => save(id), [id])
```

<a id="react-hooks-memoized-effect-dependencies"></a>
### react-hooks/memoized-effect-dependencies

An effect depends on a value that changes every render. Fix: remove the effect (Studio bans them); derive during render or use the event handler.

```tsx
// Before
useEffect(fn, [{ a }])
// After
const value = derive(a)
```

<a id="react-hooks-no-deriving-state-in-effects"></a>
### react-hooks/no-deriving-state-in-effects

An effect copies a derived value into state, causing an extra render and stale data. Fix: compute the value during render.

```tsx
// Before
useEffect(() => setFull(first + last), [first, last])
// After
const full = first + last
```

<a id="react-hooks-preserve-manual-memoization"></a>
### react-hooks/preserve-manual-memoization

The React Compiler cannot keep this useMemo/useCallback, so it skips the component. Fix: fix the dependencies, or remove the manual memo and let the compiler memoise.

```tsx
// Before
useMemo(() => f(a.b), [a])
// After
const value = f(a.b)
```

<a id="react-hooks-purity"></a>
### react-hooks/purity

Render calls an impure function (Date.now, Math.random, ...), so output changes between renders. Fix: compute it in an event handler, or pass it in as a prop or state.

```tsx
// Before
const id = Math.random()
// After
const id = useId()
```

<a id="react-hooks-refs"></a>
### react-hooks/refs

A ref is read or written during render, so the UI does not update when it changes. Fix: use state for values shown on screen; touch ref.current only in event handlers or ref callbacks.

```tsx
// Before
return <Text>{countRef.current}</Text>
// After
return <Text>{count}</Text>
```

<a id="react-hooks-rule-suppression"></a>
### react-hooks/rule-suppression

A React rule is suppressed with a comment, so the compiler skips this code. Fix: remove the suppression and fix the code.

```tsx
// Before
// eslint-disable-next-line react-hooks/exhaustive-deps
// After
useMemo(() => f(a), [a])
```

<a id="react-hooks-rules-of-hooks"></a>
### react-hooks/rules-of-hooks

A hook is called conditionally, in a loop or outside a component. Fix: call hooks unconditionally at the top of a component or custom hook.

```tsx
// Before
if (id) { const q = useQuery(opts) }
// After
const q = useQuery({ ...opts, enabled: Boolean(id) })
```

<a id="react-hooks-set-state-in-effect"></a>
### react-hooks/set-state-in-effect

setState inside an effect causes an extra render and usually copies derived data. Fix: derive the value during render, reset with a key, or set it in the event handler.

```tsx
// Before
useEffect(() => setRows(filter(data)), [data])
// After
const rows = filter(data)
```

<a id="react-hooks-set-state-in-render"></a>
### react-hooks/set-state-in-render

setState during render triggers another render and can loop forever. Fix: derive the value during render, or reset with a key.

```tsx
// Before
if (prop !== prev) setPrev(prop)
// After
<Editor key={prop} />
```

<a id="react-hooks-static-components"></a>
### react-hooks/static-components

A component is created during render, so it remounts and loses state every time. Fix: define it at module level and pass data as props.

```tsx
// Before
const Cell = makeCell(col); return <Cell />
// After
return <Cell column={col} />
```

<a id="react-hooks-syntax"></a>
### react-hooks/syntax

The React Compiler cannot parse this syntax. Fix: rewrite it in plain supported TypeScript.

```tsx
// Before
with (obj) {}
// After
obj.value
```

<a id="react-hooks-todo"></a>
### react-hooks/todo

The React Compiler does not support this pattern yet, so the component is not optimised. Fix: simplify the code (extract a function or component) so the compiler can handle it.

```tsx
// Before
try { ... } finally { ... } // in render
// After
const value = safeRead(input)
```

<a id="react-hooks-unsupported-syntax"></a>
### react-hooks/unsupported-syntax

This syntax (eval, with, ...) is not supported by the React Compiler. Fix: replace it with plain code.

```tsx
// Before
eval(code)
// After
parse(code)
```

<a id="react-hooks-use-memo"></a>
### react-hooks/use-memo

useMemo is used incorrectly (async callback, arguments, or no return). Fix: pass a synchronous function with no parameters that returns the value.

```tsx
// Before
useMemo(async () => load(), [])
// After
useQuery({ queryKey, queryFn: load })
```

<a id="react-hooks-void-use-memo"></a>
### react-hooks/void-use-memo

This useMemo returns nothing or its result is unused. Fix: return the value and use it; move side effects to an event handler.

```tsx
// Before
useMemo(() => { track(x) }, [x])
// After
onClick={() => track(x)}
```

<a id="react-refresh-only-export-components"></a>
### react-refresh/only-export-components

This file exports components and non-components, so Fast Refresh reloads the whole page. Fix: move constants, hooks and helpers into a separate .ts file.

```tsx
// Before
export const COLUMNS = []
export function Table() {}
// After
// columns.ts
export const COLUMNS = []
// Table.tsx
export function Table() {}
```

<a id="react-you-might-not-need-an-effect-no-adjust-state-on-prop-change"></a>
### react-you-might-not-need-an-effect/no-adjust-state-on-prop-change

An effect adjusts state when a prop changes, which renders twice with stale data. Fix: derive the value during render, or reset the component with a key.

```tsx
// Before
useEffect(() => setPage(1), [filter])
// After
<Results key={filter} filter={filter} />
```

<a id="react-you-might-not-need-an-effect-no-chain-state-updates"></a>
### react-you-might-not-need-an-effect/no-chain-state-updates

An effect sets state in response to other state, chaining extra renders. Fix: compute both updates together in the event handler.

```tsx
// Before
useEffect(() => setB(f(a)), [a])
// After
function onChange(a) { setA(a); setB(f(a)) }
```

<a id="react-you-might-not-need-an-effect-no-derived-state"></a>
### react-you-might-not-need-an-effect/no-derived-state

State is set from other props/state in an effect; it is derived data and goes stale. Fix: compute it during render (useMemo only if slow).

```tsx
// Before
useEffect(() => setTotal(sum(lines)), [lines])
// After
const total = sum(lines)
```

<a id="react-you-might-not-need-an-effect-no-event-handler"></a>
### react-you-might-not-need-an-effect/no-event-handler

An effect reacts to state set by a user action; that logic belongs to the action. Fix: move it into the event handler.

```tsx
// Before
useEffect(() => { if (saved) toast('Saved') }, [saved])
// After
function onSave() { save(); toast('Saved') }
```

<a id="react-you-might-not-need-an-effect-no-external-store-subscription"></a>
### react-you-might-not-need-an-effect/no-external-store-subscription

An effect subscribes to an external store and copies it into state. Fix: use useSyncExternalStore (or the Zustand store hook).

```tsx
// Before
useEffect(() => store.subscribe(() => setV(store.get())), [])
// After
const v = useSyncExternalStore(store.subscribe, store.get)
```

<a id="react-you-might-not-need-an-effect-no-initialize-state"></a>
### react-you-might-not-need-an-effect/no-initialize-state

An effect sets the initial state after the first render. Fix: pass the initial value (or initialiser) to useState.

```tsx
// Before
useEffect(() => setDraft(load()), [])
// After
const [draft, setDraft] = useState(load)
```

<a id="react-you-might-not-need-an-effect-no-pass-data-to-parent"></a>
### react-you-might-not-need-an-effect/no-pass-data-to-parent

An effect passes data up to the parent, so data flows backwards. Fix: fetch or compute the data in the parent and pass it down.

```tsx
// Before
useEffect(() => onData(data), [data])
// After
const { data } = useQuery(opts) // in the parent
```

<a id="react-you-might-not-need-an-effect-no-pass-live-state-to-parent"></a>
### react-you-might-not-need-an-effect/no-pass-live-state-to-parent

An effect reports local state to the parent after every change. Fix: call the parent callback in the same event handler, or lift the state up.

```tsx
// Before
useEffect(() => onChange(value), [value])
// After
function update(v) { setValue(v); onChange(v) }
```

<a id="react-you-might-not-need-an-effect-no-reset-all-state-on-prop-change"></a>
### react-you-might-not-need-an-effect/no-reset-all-state-on-prop-change

An effect resets all state when a prop changes, after a render with stale state. Fix: give the component key={prop} so React resets it.

```tsx
// Before
useEffect(() => { setA(init); setB(init) }, [id])
// After
<Profile key={id} id={id} />
```

<a id="require-yield"></a>
### require-yield

This generator never yields. Fix: add a yield or make it a normal function.

```tsx
// Before
function* gen() { return 1 }
// After
function gen() { return 1 }
```

<a id="sonarjs-code-eval"></a>
### sonarjs/code-eval

Running code from a string (eval, new Function) is unsafe and untyped. Fix: call a real function, or parse the data with JSON.parse or a typed parser.

```tsx
// Before
new Function('return ' + expr)()
// After
evaluateExpression(parseExpression(expr))
```

<a id="sonarjs-cognitive-complexity"></a>
### sonarjs/cognitive-complexity

This function is too hard to follow (cognitive complexity over 15). Fix: extract named steps, return early and replace nested conditions with lookups.

```tsx
// Before
function f() { if (a) { for (…) { if (b && c) … } } }
// After
function f() { if (!a) return
  rows.forEach(applyRow) }
```

<a id="sonarjs-concise-regex"></a>
### sonarjs/concise-regex

This regex can be written shorter. Fix: use the concise form such as \d or {n}.

```tsx
// Before
/[0-9]/
// After
/\d/
```

<a id="sonarjs-different-types-comparison"></a>
### sonarjs/different-types-comparison

These values have different types, so === is always false. Fix: convert one side first (Number(x), String(x)) or compare the right field.

```tsx
// Before
if (count === '0')
// After
if (count === 0)
```

<a id="sonarjs-duplicates-in-character-class"></a>
### sonarjs/duplicates-in-character-class

This regex character class lists the same character twice. Fix: remove the duplicate.

```tsx
// Before
/[aa-z]/
// After
/[a-z]/
```

<a id="sonarjs-function-return-type"></a>
### sonarjs/function-return-type

This function returns values of different types. Fix: return one type, or a typed union the caller handles explicitly.

```tsx
// Before
function f(a) { return a ? 1 : 'none' }
// After
function f(a): number | null { return a ? 1 : null }
```

<a id="sonarjs-no-all-duplicated-branches"></a>
### sonarjs/no-all-duplicated-branches

Every branch of this condition does the same thing. Fix: remove the condition and keep one branch.

```tsx
// Before
if (a) run() else run()
// After
run()
```

<a id="sonarjs-no-alphabetical-sort"></a>
### sonarjs/no-alphabetical-sort

sort() without a comparator sorts by string code units, so numbers and accents sort wrong. Fix: pass a comparator, e.g. (a, b) => a.localeCompare(b) or a - b.

```tsx
// Before
names.sort()
// After
names.sort((a, b) => a.localeCompare(b))
```

<a id="sonarjs-no-array-delete"></a>
### sonarjs/no-array-delete

delete on an array leaves a hole. Fix: use splice, or filter into a new array.

```tsx
// Before
delete rows[i]
// After
const next = rows.filter((_, j) => j !== i)
```

<a id="sonarjs-no-collapsible-if"></a>
### sonarjs/no-collapsible-if

These nested ifs can be one condition. Fix: merge them with &&.

```tsx
// Before
if (a) { if (b) run() }
// After
if (a && b) run()
```

<a id="sonarjs-no-collection-size-mischeck"></a>
### sonarjs/no-collection-size-mischeck

A size or length is never negative, so this check is always true or false. Fix: compare with > 0 or === 0.

```tsx
// Before
if (items.length >= 0)
// After
if (items.length > 0)
```

<a id="sonarjs-no-dead-store"></a>
### sonarjs/no-dead-store

This value is assigned but never read. Fix: remove the assignment or use the value.

```tsx
// Before
let x = load()
x = 2
// After
const x = 2
```

<a id="sonarjs-no-duplicate-string"></a>
### sonarjs/no-duplicate-string

This string literal is repeated, so a change in one place misses the others. Fix: put it in one named constant.

```tsx
// Before
post('/api/v1/x'); get('/api/v1/x'); del('/api/v1/x')
// After
const X_PATH = '/api/v1/x'
```

<a id="sonarjs-no-duplicated-branches"></a>
### sonarjs/no-duplicated-branches

Two branches have the same body. Fix: merge their conditions.

```tsx
// Before
if (a) run() else if (b) run()
// After
if (a || b) run()
```

<a id="sonarjs-no-element-overwrite"></a>
### sonarjs/no-element-overwrite

This element is written twice in a row; the first write is lost. Fix: remove the first write or use a different key.

```tsx
// Before
map.set('a', 1)
map.set('a', 2)
// After
map.set('a', 2)
```

<a id="sonarjs-no-empty-collection"></a>
### sonarjs/no-empty-collection

This collection is read but never filled. Fix: fill it or remove it.

```tsx
// Before
const seen = []
if (seen.includes(x))
// After
const seen = rows.map(key)
if (seen.includes(x))
```

<a id="sonarjs-no-floating-point-equality"></a>
### sonarjs/no-floating-point-equality

Floating-point numbers are not exact, so === can fail for money and totals. Fix: compare integer minor units, or within a tolerance.

```tsx
// Before
if (total === 0.3)
// After
if (Math.abs(total - 0.3) < 0.005)
```

<a id="sonarjs-no-gratuitous-expressions"></a>
### sonarjs/no-gratuitous-expressions

This condition is already known at this point, so it is always true or false. Fix: remove the redundant check.

```tsx
// Before
if (a) { if (a) run() }
// After
if (a) run()
```

<a id="sonarjs-no-identical-conditions"></a>
### sonarjs/no-identical-conditions

This condition repeats an earlier one in the chain, so its branch never runs. Fix: test the condition you meant.

```tsx
// Before
if (a) … else if (a) …
// After
if (a) … else if (b) …
```

<a id="sonarjs-no-identical-expressions"></a>
### sonarjs/no-identical-expressions

Both sides of this operator are the same. Fix: compare the values you meant.

```tsx
// Before
if (a.id === a.id)
// After
if (a.id === b.id)
```

<a id="sonarjs-no-identical-functions"></a>
### sonarjs/no-identical-functions

This function duplicates another one. Fix: keep one function and call it from both places.

```tsx
// Before
const f = (x) => x * 2
const g = (x) => x * 2
// After
const double = (x) => x * 2
```

<a id="sonarjs-no-ignored-return"></a>
### sonarjs/no-ignored-return

The result of this pure call is thrown away, so it does nothing. Fix: use the returned value (these methods do not change the original).

```tsx
// Before
name.trim()
// After
const clean = name.trim()
```

<a id="sonarjs-no-invariant-returns"></a>
### sonarjs/no-invariant-returns

This function returns the same value on every path. Fix: return the value directly, or return void.

```tsx
// Before
function f() { if (a) return true; return true }
// After
function f() { return true }
```

<a id="sonarjs-no-inverted-boolean-check"></a>
### sonarjs/no-inverted-boolean-check

Negating a comparison is harder to read than the opposite operator. Fix: use the opposite operator.

```tsx
// Before
if (!(a === b))
// After
if (a !== b)
```

<a id="sonarjs-no-misleading-array-reverse"></a>
### sonarjs/no-misleading-array-reverse

reverse() and sort() change the original array, which may be props or state. Fix: use toReversed() / toSorted(), which return a copy.

```tsx
// Before
const latest = props.rows.reverse()
// After
const latest = props.rows.toReversed()
```

<a id="sonarjs-no-nested-assignment"></a>
### sonarjs/no-nested-assignment

An assignment inside another expression is easy to misread. Fix: assign on its own line.

```tsx
// Before
if ((x = next()))
// After
const x = next()
if (x)
```

<a id="sonarjs-no-nested-switch"></a>
### sonarjs/no-nested-switch

A switch inside a switch is hard to follow. Fix: move the inner switch into a named function.

```tsx
// Before
switch (a) { case 1: switch (b) {} }
// After
switch (a) { case 1: return handleB(b) }
```

<a id="sonarjs-no-nested-template-literals"></a>
### sonarjs/no-nested-template-literals

A template literal inside another is hard to read. Fix: build the inner part in a named variable first.

```tsx
// Before
`a ${b ? `c ${d}` : ""}`
// After
const suffix = b ? `c ${d}` : ""
`a ${suffix}`
```

<a id="sonarjs-no-redundant-assignments"></a>
### sonarjs/no-redundant-assignments

This assigns a variable the value it already has. Fix: remove the assignment.

```tsx
// Before
x = 1
x = 1
// After
x = 1
```

<a id="sonarjs-no-redundant-boolean"></a>
### sonarjs/no-redundant-boolean

Comparing with true/false literals is redundant. Fix: use the boolean directly.

```tsx
// Before
if (isOpen === true)
// After
if (isOpen)
```

<a id="sonarjs-no-redundant-jump"></a>
### sonarjs/no-redundant-jump

This return/continue/break is the last statement and does nothing. Fix: remove it.

```tsx
// Before
function f() { run(); return }
// After
function f() { run() }
```

<a id="sonarjs-no-redundant-optional"></a>
### sonarjs/no-redundant-optional

This property is both optional (?) and typed | undefined. Fix: keep one of the two.

```tsx
// Before
name?: string | undefined
// After
name?: string
```

<a id="sonarjs-no-same-line-conditional"></a>
### sonarjs/no-same-line-conditional

An if starts on the same line as the previous block's end, so it reads like else-if. Fix: write else if, or start it on a new line.

```tsx
// Before
if (a) {} if (b) {}
// After
if (a) {} else if (b) {}
```

<a id="sonarjs-no-selector-parameter"></a>
### sonarjs/no-selector-parameter

A boolean parameter makes one function do two jobs. Fix: split it into two named functions.

```tsx
// Before
save(doc, true)
// After
saveAndSubmit(doc)
```

<a id="sonarjs-no-small-switch"></a>
### sonarjs/no-small-switch

A switch with fewer than 3 cases is clearer as an if. Fix: use if/else.

```tsx
// Before
switch (a) { case 'x': run() }
// After
if (a === 'x') run()
```

<a id="sonarjs-no-try-promise"></a>
### sonarjs/no-try-promise

A try around a promise that is not awaited never catches its error. Fix: await the promise inside try, or use .catch().

```tsx
// Before
try { save() } catch (e) {}
// After
try { await save() } catch (e) {}
```

<a id="sonarjs-no-undefined-argument"></a>
### sonarjs/no-undefined-argument

Passing undefined explicitly is the same as leaving the argument out. Fix: omit the argument.

```tsx
// Before
load(id, undefined)
// After
load(id)
```

<a id="sonarjs-no-unenclosed-multiline-block"></a>
### sonarjs/no-unenclosed-multiline-block

Only the first indented line belongs to this braceless if/loop. Fix: add braces around the block.

```tsx
// Before
if (a)
  run()
  stop()
// After
if (a) {
  run()
  stop()
}
```

<a id="sonarjs-no-unused-collection"></a>
### sonarjs/no-unused-collection

This collection is filled but never read. Fix: read it or remove it.

```tsx
// Before
const seen = []
seen.push(x)
// After
// removed
```

<a id="sonarjs-no-use-of-empty-return-value"></a>
### sonarjs/no-use-of-empty-return-value

This function returns nothing, so its result is always undefined. Fix: do not use the result, or make the function return a value.

```tsx
// Before
const x = log(a)
// After
log(a)
```

<a id="sonarjs-no-useless-increment"></a>
### sonarjs/no-useless-increment

This increment is lost because the result is discarded. Fix: increment the variable itself, or return i + 1.

```tsx
// Before
return i++
// After
return i + 1
```

<a id="sonarjs-non-existent-operator"></a>
### sonarjs/non-existent-operator

=+, =- or =! is probably a typo for +=, -= or !=. Fix: use the intended operator.

```tsx
// Before
total =+ price
// After
total += price
```

<a id="sonarjs-prefer-immediate-return"></a>
### sonarjs/prefer-immediate-return

A variable is declared only to be returned on the next line. Fix: return the expression directly.

```tsx
// Before
const result = calc()
return result
// After
return calc()
```

<a id="sonarjs-prefer-read-only-props"></a>
### sonarjs/prefer-read-only-props

Component props are mutable in the type, but React props must never change. Fix: mark the props type Readonly<…> (or readonly fields).

```tsx
// Before
function Card(props: CardProps)
// After
function Card(props: Readonly<CardProps>)
```

<a id="sonarjs-prefer-single-boolean-return"></a>
### sonarjs/prefer-single-boolean-return

An if that returns true/false can return the condition. Fix: return the condition directly.

```tsx
// Before
if (a) return true
return false
// After
return a
```

<a id="sonarjs-prefer-specific-assertions"></a>
### sonarjs/prefer-specific-assertions

A generic assertion gives a vague failure message. Fix: use the specific matcher, e.g. toHaveLength or toBeNull.

```tsx
// Before
expect(rows.length).toBe(2)
// After
expect(rows).toHaveLength(2)
```

<a id="sonarjs-pseudo-random"></a>
### sonarjs/pseudo-random

Math.random() is predictable and not safe for ids or tokens. Fix: use crypto.randomUUID() or crypto.getRandomValues().

```tsx
// Before
const id = Math.random().toString(36)
// After
const id = crypto.randomUUID()
```

<a id="sonarjs-single-character-alternation"></a>
### sonarjs/single-character-alternation

An alternation of single characters is slower and longer than a class. Fix: use a character class.

```tsx
// Before
/a|b|c/
// After
/[abc]/
```

<a id="sonarjs-super-linear-regex"></a>
### sonarjs/super-linear-regex

This regex can backtrack for a very long time on some input. Fix: remove nested or overlapping quantifiers, or parse without a regex.

```tsx
// Before
/(a+)+$/
// After
/a+$/
```

<a id="sonarjs-testing-library-query-assertion"></a>
### sonarjs/testing-library-query-assertion

This assertion checks a query result in a way that hides the real failure. Fix: use the matching query (getBy for presence, queryBy + toBeNull for absence) or toBeInTheDocument.

```tsx
// Before
expect(screen.queryByText('Paid')).toBeTruthy()
// After
expect(screen.getByText('Paid')).toBeInTheDocument()
```

<a id="sonarjs-use-type-alias"></a>
### sonarjs/use-type-alias

This union or object type is repeated inline. Fix: name it once with a type alias.

```tsx
// Before
function a(s: 'x' | 'y' | 'z')
function b(s: 'x' | 'y' | 'z')
// After
type Mode = 'x' | 'y' | 'z'
```

<a id="studio-library-only-imports"></a>
### studio/library-only-imports

Feature code imports a third-party UI package directly. Fix: import it from src/components/ui; wrap or re-export it there first.

```tsx
// Before
import { Trash } from 'lucide-react'
// After
// after re-exporting it from the library
import { Trash } from '@/components/ui/icons'
```

<a id="studio-library-only-jsx"></a>
### studio/library-only-jsx

Feature code renders an intrinsic HTML/SVG element instead of a library component. Fix: compose the UI from src/components/ui (Card, Button, Field, Table, …); add a missing primitive to the library first.

```tsx
// Before
<div className="card"><button onClick={save}>Save</button></div>
// After
<Card><Button onClick={save}>Save</Button></Card>
```

<a id="studio-no-ambiguous-catalog-find"></a>
### studio/no-ambiguous-catalog-find

.find() on the catalog silently picks one of several matching queries or operations (#266). Fix: filter, then require exactly one match and report the ambiguity to the user.

```tsx
// Before
catalog.published_queries.find((q) => q.owner_module_id === owner)
// After
const matches = catalog.published_queries.filter((q) => q.owner_module_id === owner)
if (matches.length !== 1) return { error: "ambiguous" }
```

<a id="studio-no-native-control"></a>
### studio/no-native-control

Native selects, date/time inputs, dialogs and window.alert/confirm/prompt bypass the component library. Fix: use SelectField, DatePicker, Dialog or ConfirmDialog from src/components/ui.

```tsx
// Before
<select value={v} onChange={set}>…</select>
if (confirm("Delete?")) remove()
// After
<SelectField value={v} onValueChange={set} options={options} />
<ConfirmDialog onConfirm={remove} />
```

<a id="studio-no-retired-schema-field"></a>
### studio/no-retired-schema-field

schema.workflow is retired; the Engine never sends it, so code or fixtures using it never match real tenants. Fix: use the v2 workflow/automation contract.

```tsx
// Before
const states = schema.workflow?.states
// After
const states = workflowFor(doctype)?.states
```

<a id="studio-no-stale-row-copy"></a>
### studio/no-stale-row-copy

A copy of a server row kept in state or a store goes stale, so stock and price checks read old values (undakit-ui #265). Fix: store the row key and look the row up from the TanStack Query data at read time.

```tsx
// Before
addLine({ id, row: product })
if (qty > line.row.stock) warn()
// After
addLine({ id })
const product = rowsById.get(line.id)
if (product && qty > product.stock) warn()
```

<a id="studio-no-untyped-api-call"></a>
### studio/no-untyped-api-call

An api call without a response type lets wire values be assumed to have any shape. Fix: pass the generated contract type, api.get<ContractType>(path), or parse the result.

```tsx
// Before
const data = await api.get('/api/v1/x')
// After
const data = await api.get<XResponse>('/api/v1/x')
```

<a id="studio-no-untyped-string-method"></a>
### studio/no-untyped-string-method

A string method is called on an any/unknown wire value that may be a number or null (the till close crash, #266). Fix: convert with String(value) or parse the response with its generated contract type first.

```tsx
// Before
denomination.label.split(" ")
// After
String(denomination.label).split(" ")
```

<a id="studio-no-vertical-vocabulary"></a>
### studio/no-vertical-vocabulary

A POS or CRM name is hard-coded in client code; verticals are config packs, not code. Fix: read the operation, query, status or field name from the catalog or manifest.

```tsx
// Before
runOperation('close_session')
// After
runOperation(manifest.session.close_operation)
```

<a id="studio-no-visible-scrollbar"></a>
### studio/no-visible-scrollbar

A scrolling container shows a scrollbar in app chrome. Fix: make the content fit, or add [scrollbar-width:none] [&::-webkit-scrollbar]:hidden (or ws-scroll-row) to the same class string.

```tsx
// Before
<ScrollArea className="overflow-y-auto">
// After
<ScrollArea className="overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
```

<a id="use-isnan"></a>
### use-isnan

Comparing with NaN is always false. Fix: use Number.isNaN(x).

```tsx
// Before
if (x === NaN)
// After
if (Number.isNaN(x))
```

<a id="valid-typeof"></a>
### valid-typeof

typeof is compared with a string it can never return. Fix: use a valid name: string, number, bigint, boolean, symbol, undefined, object, function.

```tsx
// Before
typeof x === 'strng'
// After
typeof x === 'string'
```
