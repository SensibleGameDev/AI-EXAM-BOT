# Usage analytics (PostHog)

## Activate

1. Create a free PostHog Cloud project at https://posthog.com (EU or US).
2. Copy the **Project API key** (`phc_...`) from project settings. Never use a personal or secret API key.
3. In `analytics-config.js`, set `projectKey`, `region` and `allowedHosts` to the exact production hostname(s), without scheme or path.
4. Deploy the files to Vercel normally. No build, database, extra Vercel Function, or environment variable is required.
5. Open the production site: collection starts automatically without a consent prompt, unless this browser opted out or sends DNT/GPC. Confirm `$pageview` and `app_opened` in PostHog's live events. Create a test and answer it, then confirm the events below.

Until the key and hostnames are configured, collection is disabled. Localhost, tests and other hostnames do not send events. The public project key is intentionally browser-visible; it only permits event ingestion, not reading reports. Reports are private in the owner's PostHog dashboard, not in the app's existing personal progress counters.

## Suggested dashboard

| Insight | Definition |
| --- | --- |
| Visitors | Unique users for `app_opened`, grouped by day/week/month |
| Active learners | Unique users for `quiz_started` or `exercise_created` |
| Popular formats | Total `exercise_created`, breakdown by `mode` |
| Completion funnel | `app_opened` → `exercise_created` (quiz/multiquiz) → `quiz_started` → `quiz_completed`, conversion window 7 days |
| Repeat practice | `review_started`, breakdown by `review` |
| Returning learners | Retention from `quiz_started` to `quiz_started` on later days |
| AI reliability | `ai_request_finished`, breakdown by `outcome`; average and p95 `duration_ms` |

Additional events: `material_loaded` (extension only), `question_saved`. Quiz completion includes `count`, `correct`, and `review`. `quiz_started` means the first submitted answer, not merely opening the exercise. Completed attempts are counted once by existing saved score state. Review attempts are separate from generated exercises. AI timing is the full user operation including a possible parsing retry; cancellations and invalid structured responses are separate outcomes. Cancelled/stale responses do not generate exercise events.

## Scope and privacy

- Collection is on by default without a consent prompt. There is no analytics checkbox or provider text in the site interface. Existing explicit opt-outs are preserved; DNT/GPC disable collection. Counts are not total traffic.
- Random browser ID persists locally for return-visit analysis. There are no accounts: devices, browsers and cleared storage can count as different visitors.
- No message bodies, material, filenames, exercise text, URL parameters/fragments, referrers, automatic clicks or session recordings are sent. Geolocation enrichment and person profiles are disabled. PostHog still receives network requests and their source IP at transport level.
- The existing `window.examAnalytics.setConsent(false)` preference API removes the local analytics ID and stops collection. Already sent events are not withdrawn.
- There is no historical backfill. Network/ad-blocker failures drop events without blocking the app; counts are approximate and client events are not an audit trail.
- The browser sends allowlisted events directly to PostHog's supported public capture endpoint. No additional runtime package or server is used. Production CSP permits only EU/US ingestion domains in addition to existing sources.
- Free plan limits: https://posthog.com/product-analytics/pricing. Stay on the free plan without adding a payment card if paid usage is not wanted.

## Checks

`node tests/analytics.cjs`

`node tests/regression.cjs`

The automated checks use mocked capture requests. Real ingestion must be verified after configuring a real project and deploying. API reference: https://posthog.com/docs/api/capture

## Standard PostHog overview

The app sends `$pageview` alongside `app_opened` automatically when collection is enabled. Standard Active users and pageview reports use `$pageview`; historical `app_opened` events remain available in custom Trends reports (Unique users). Earlier events are not backfilled as pageviews. All events include an anonymous session ID, renewed after 30 minutes of inactivity or 24 hours. Only the fixed public site URL and `/` pathname are sent, never query parameters or fragments. Sessions group actions, not recordings; duration reflects time between observed events, not continuous attention. Country and device reports are not populated by this minimal integration.
