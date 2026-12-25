# Hoja storefront analytics

Hoja sends explicit, anonymous storefront events to PostHog. It does not enable
autocapture, session replay, or identity capture. The integration lives in the
client; no storefront analytics workflow or domain event store is added to
Undakit Engine.

## Configure the provider

Set these runtime variables on the Hoja Forms service in Dokploy:

| Variable | Value |
| --- | --- |
| `HOJA_POSTHOG_PROJECT_KEY` | The PostHog **project token** (write-only/public token, not a personal API key) |
| `HOJA_POSTHOG_API_HOST` | `https://us.i.posthog.com`, `https://eu.i.posthog.com`, or the base URL of your self-hosted PostHog instance |

The nginx runtime config injects them at `/hoja-runtime-config.js`, so changing
the values does not require a frontend rebuild. Leave the project key empty to
keep capture disabled. Events remain in a small, privacy-safe browser queue and
are sent after a key is configured.

In PostHog, turn on **Discard client IP data** in project settings if IP
addresses must not be retained. PostHog documents this project setting in its
[data storage guide](https://posthog.com/docs/privacy/data-storage).

## Events

The client sends these event names:

`store_view`, `search_submitted`, `product_view`, `option_selected`,
`add_to_bag`, `checkout_started`, `order_submitted`, `payment_prompt_sent`,
`payment_verified`, and `request_submitted`.

It also sends `payment_state_changed` with an enumerated outcome (`pending`,
`timed_out`, `declined`, or `failed`) so an attempt can be distinguished from a
verified payment. Every event has a random event UUID, random anonymous visitor
ID, session ID, opaque journey ID, server-independent event timestamp, store ID,
flow type, catalog shape, and device class. Event properties never accept
customer answers, names, phone numbers, addresses, emails, or search text.

The catalog-shape values are `single_product`, `small_variants`, and
`category_driven`. Use `store_shape` and `flow_type` as breakdowns in PostHog
insights. Use `journey_id` to isolate one order or request sequence. Create
separate funnels for the order flow and request flow; request submissions are
not order conversions. Since the client has no PostHog query credential, report
creation and reading stay in the PostHog dashboard rather than a domain-specific
Engine endpoint.

## Provider references

- PostHog supports custom events and product funnels. Its current pricing page
  lists one million product analytics events per month in the free tier:
  [pricing](https://posthog.com/product-analytics/pricing).
- PostHog's public capture API accepts project-token authenticated event
  capture: [capture API](https://posthog.com/docs/api/capture-v1).
- Umami is a reasonable self-hosted alternative and documents custom event
  properties and ordered funnels: [event data](https://docs.umami.is/docs/event-data),
  [funnels](https://docs.umami.is/docs/funnel). The current adapter targets
  PostHog; switching providers requires only replacing this client adapter.
