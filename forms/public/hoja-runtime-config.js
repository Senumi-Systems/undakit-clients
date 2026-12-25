// Production values are injected by the nginx runtime template. Local builds
// safely leave analytics disabled until a project token is configured.
window.__HOJA_ANALYTICS_CONFIG__ = { posthogProjectKey: '', posthogApiHost: 'https://us.i.posthog.com' }
