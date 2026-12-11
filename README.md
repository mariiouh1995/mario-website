
# Mario Schubert Website and CRM

The public website, customer portal and admin run in the existing Vercel project.
Website content is managed under **Admin > Website**, not through Storyblok.

## Development

Use Node.js 24, `npm ci` and `npm run dev`. The local preview runs at
`http://127.0.0.1:5180` and includes the local API handlers. Create `.env.local`
from the existing Vercel environment. These values are server secrets and must
never use a `VITE_` prefix or be committed. A production database connection means
local CRM edits affect real records.

`npm run build` builds both the browser app and server-rendered public pages.
The Vercel routes intentionally render public pages before checking static files.

## Content and Data

- Website drafts and published content use the `mario_website_content` Neon table.
- Save updates only the draft; Publish updates the public website. Concurrent
  changes are rejected rather than overwritten. Public content caches for up to
  five seconds in the function and 60 seconds on Vercel's CDN, so a publish appears
  within about a minute. The captured website is an availability fallback, not CRM
  mock data.
- Text and media can be selected in the preview. Packages, FAQs,
  reviews and SEO fields are also editable under Inhalte.
- Select a page image (or an empty area of its hero background) to adjust its
  position with the 9-point grid. Desktop and mobile positions are independent,
  stored with the media record, and follow the draft/publish workflow. Reset
  restores the curated default. Gallery photos retain their full aspect ratio.
- Admin > Website > Galerien manages wedding, animal and portrait gallery images:
  upload or select media, replace images, edit descriptions/categories, reorder,
  and remove images. Imported duplicates are handled as one image per gallery.
  Removing a gallery image keeps its media file available elsewhere. All changes
  remain in the draft until Publish. Gallery order is no longer randomized.
- Media are served from the `mario-media` Blob store in Julius' Vercel Pro team
  (service code: private repo `bthginfo/mario-media`). Every image exists as
  `w400|w800|w1600|w2560.webp` (or `.jpg`); `imageUrl`/`imageSrcSet` in
  `src/content/media.ts` choose the width per placement. Files are immutable and cached
  for a year.
- Stored URLs from the former Blob store (`media-map.json`) and ImageKit originals
  (`media-library.json`, written by the one-time migration) resolve to the library.
  Images added later through the ImageKit sync stay on ImageKit and are resized there.
- Admin uploads go from the browser to the library via
  `https://mario-media.vercel.app/api/upload`, which checks the admin password against
  `/api/admin-verify`. Photos are compressed in the browser first (four WebP widths,
  metadata removed); SVG/GIF and videos (max. 60 MB) are uploaded unchanged, so compress
  videos beforehand (e.g. 1280 px, H.264, no audio). The hero clips are such copies.
- Public packages show prices on request. Historical CRM services, prices,
  payments, offers, portal tokens and Google Drive integrations are preserved.

## Consent and Verification

The existing GA4 property is `G-YPBWYFCNYX`; `VITE_GA_MEASUREMENT_ID` can override
it. The existing Google tag loader is `GT-W6X7KF8B` (`VITE_GOOGLE_TAG_ID` can override it); the stream’s G- loader alias currently returns 404. Events remain routed to `G-YPBWYFCNYX`. Analytics and YouTube require separate opt-in. Admin, portal, offer and editor
preview routes are not tracked. Consent expires after 180 days and can be withdrawn.

Run `npm run test:website` for unit tests. With the local API running, use
`node tests/seo.mjs`, `node tests/website-api.mjs`, `node tests/crm-read.mjs`,
`node tests/website-browser.mjs` and `node tests/consent-browser.mjs` for integration
checks. The browser upload test removes its temporary upload folder afterward when
`MEDIA_BLOB_READ_WRITE_TOKEN` (the mario-media store token) is set. Tests do
not send customer emails. Backups, credentials and screenshots are gitignored.

`node tests/ui-regressions.mjs` checks modal keyboard controls, responsive CRM
views and gallery editing without saving changes. `node tests/ui-audit.mjs`
captures the eight public pages at four widths and checks layout geometry.
Set `TEST_BASE_URL` for regression tests and `UI_AUDIT_BASE_URL` for the audit;
the gallery regression test defaults to the local port 5181.
`node tests/image-framing-editor.mjs` exercises the 9-point controls without
saving; `node tests/image-framing.mjs` captures original/cropped image comparisons.

Consent controls do not replace verification of the business's provider contracts,
Analytics account settings or the completeness of its legal disclosures.

## October 2026 Editorial Update

- Public pages keep the same React/Vite, Neon, Blob and Vercel architecture.
  The original contact modal and existing enquiry APIs remain in use.
  The CRM must confirm storage before success is shown; a failed notification
  email does not erase a saved enquiry. Phone is optional, and package interest
  and open dates are retained. Existing analytics consent protections remain.
- Texts live in the existing page stories. New FAQ entries use the FAQ manager;
  `relaunch_page` selects `weddings`, `animals`, `portrait` or `about`. `public_visible`
  controls public package/FAQ/review visibility. Wedding testimonials use topic
  `wedding`; original quotations are not rewritten or presented as a current
  Google aggregate rating. Public packages still show prices on request.
- The original pre-relaunch layout (commit `3a99b311`) is the design authority:
  original video heroes, typefaces, section order, spacing, galleries, five photo
  packages and the photo/video package tabs. The 9-point controls and gallery
  manager remain available. Only copy and SEO are adapted to the briefing.
  The former `/kontakt` URL redirects to the existing enquiry modal.
- `node --import tsx scripts/relaunch-content.mjs` previews the one-time content
  migration. `--apply` backs up the complete website row before atomically
  updating draft and published documents. It never modifies CRM records and
  does not reset subsequent edits. Apply only with the matching code deployed.
- `node --import tsx scripts/align-original-layout-copy.mjs` previews the text-only
  alignment with the restored layout. `--apply` backs up the website row and
  preserves later manual copy edits, media, SEO and all customer records.
- `node --import tsx tests/original-layout.mjs` verifies the original CSS classes
  and inline styles against Git, public copy, responsive pages and form behaviour.
  Set `LAYOUT_FIXTURE=1` only before applying the CMS text alignment.
  `tests/inquiry-api.mjs` creates
  and deletes six clearly marked CRM test enquiries without calling email APIs.
- Prices, binding delivery times, travel allowances, staffing, studio availability,
  publication permissions and external Search Console/Business profiles still
  require Mario's factual confirmation. No speculative regional case studies or
  new price suggestions were published.

## Inquiry analytics

- `inquiry_start`: first form change per enquiry attempt with Analytics consent.
- `generate_lead`: only after `/api/submit-inquiry` confirms CRM storage. HTTP errors
  and `{ success: false }` do not count; notification failures do not erase a lead.
- `lead_type`: `wedding`, `animal`, `portrait` or `general`; registered in GA4 as
  the event-scoped dimension **Anfrageart**. No customer fields or invented values.
- GA4 property 521522654 / stream 13367252162: `generate_lead` is a key event,
  counted once per event without a default monetary value. Automatic history page
  views, form interactions and site search are disabled; the app sends its own
  consent-gated page views and confirmed enquiry events. Preserve these settings
  to avoid duplicate page views and counting attempted submissions as leads.
- Attribution retains only restricted campaign labels and the external referrer's
  origin. Other query parameters, URL fragments and private routes are excluded.
- Run `node tests/analytics-inquiries.mjs` with the local preview. It intercepts
  Google requests, CRM saves and notification email; no real enquiry is submitted.
  Run `node tests/consent-browser.mjs` for separate video consent and withdrawal.
  `node tests/analytics-transport.mjs` loads the real Google library but intercepts
  collect requests, verifying transport and destination without sending test leads.
- Standard Analytics reports can take 24–48 hours to process. Verify delivery in
  Realtime after deployment. Consent rejection, blockers and failed connections
  mean GA4 enquiry totals will not equal all enquiries saved in the CRM.

## Private KPI dashboard

Open `/admin?ansicht=kpi` or **Kennzahlen** in the existing admin navigation.
It uses the same admin login; the public website exposes neither metrics nor
customer data. The existing CRM endpoint (`action=kpi-report`, `kpi-profile`, `kpi-analysis` and `kpi-task`) requires the `x-admin-password` header and uses
`private, no-store` responses. It adds no serverless function to the existing hosting plan. Authentication values never appear in tool results.

- CRM queries are read-only: enquiry dates, linked enquiry-to-customer cohorts,
  accepted offers by response date, and recorded payments by payment date.
  Payments are summed in cents. These are not inferred bookings or invoiced revenue.
- Date selection uses Europe/Berlin, inclusive dates and the equally long preceding
  period. Unavailable sources remain null, not zero. Tracking before 11 Dec 2026
  is explicitly incomplete. Analytics totals and CRM enquiries are kept separate.
- Google Analytics property `521522654` is fixed to this business. The server
  attempts existing Google credentials with read-only Analytics access; it does
  not grant roles, enable APIs or change advertising. An authorized credential
  with the Analytics Data API enabled is required for automatic reports.
  Dedicated `GOOGLE_ANALYTICS_CLIENT_ID`, `GOOGLE_ANALYTICS_CLIENT_SECRET`,
  `GOOGLE_ANALYTICS_REFRESH_TOKEN` or `GOOGLE_ANALYTICS_SERVICE_ACCOUNT_JSON`
  can be configured instead of the existing Google variables. Never put secrets
  in browser variables or source control. Missing access is displayed clearly.
- Google Business Profile CSV imports retain only aggregate figures and exact
  report dates. Their reporting period stays visible independently of the
  dashboard date selection. Imports append; previous snapshots are retained.
- Recommendations are authored by ChatGPT **in the existing Mac chat**, not a
  disguised rules engine or an unconfigured paid API call. The authenticated page
  registers tools to read an aggregate report, import verified profile counts and
  save a short analysis with up to three evidence-based actions. In browsers
  without WebMCP, the same work is available through the visible UI and JSON
  report/copy controls. No extra AI subscription is created. The user must keep
  the admin tab signed in; this is not unattended background monitoring.
- Analyses are bound to a fingerprint of their report. A changed data basis is
  marked stale, and stale saves are rejected. Actions can be marked done or later.
  No campaign, customer record, calendar or outbound message is changed.
- KPI snapshots, analyses and action statuses are stored under `kpi_dashboard_v1`
  in the existing private `mario_crm_settings` table, with a revision check to
  prevent concurrent edits from overwriting one another. No new Drive folders,
  database tables, public metrics files, demo data or credentials are created.

Validation: `node --import tsx --test tests/kpi.test.ts tests/kpi-api.test.ts`
and `node tests/kpi-browser.mjs` (local preview on port 5182). Browser tests use
explicitly synthetic fixtures and intercept the private API; they do not edit the
production CRM. They check date steering, unknown-data states, chat tools, analysis
saving, action status, desktop/mobile layout and error-state preservation.
