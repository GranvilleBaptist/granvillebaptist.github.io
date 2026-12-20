# Pre-deployment verification

## Grouped-gallery timing update

The gallery now plays as one continuous block after the text slides, with one slide per ready image in manifest order. Photo slides last five seconds, verse slides fifteen seconds, and every other slide ten seconds. Text slides use the royal purple background so photo appearances remain together.

`node --test presentation/tests/*.test.mjs`: 13 passed, zero failed. Checks include the exact timing boundaries, gallery order, empty and single-image galleries, newly added or removed images, photo preloading failures, and retaining a current photo and its remaining time during a refresh. JavaScript syntax checks also pass. This revision changes the slide sequence and durations; the stylesheet and public website remain unchanged. The original screen-size verification below remains the record of the initial presentation layout.

Prepared on December 20, 2026 against repository commit `7737d653e8fda1f6a5644a549fd57b92d9ff7426`.

## Automated checks

`node --test presentation/tests/*.test.mjs`: 12 passed, zero failed.

Coverage includes the real scripture, missions and event data; December 20 meal cancellation and Coffee Hour; December 21 Corporate Prayer cancellation and Blue Christmas replacement; December 23 Bible Study cancellation; December 24 candlelight service; the ten-event limit; same-day grouping; news expiry; resumption of normal schedules; photo ordering and additions; missing images; temporary connection failures; empty and malformed sources; overlapping refreshes; retained current-slide countdown; pause, navigation, restart and indefinite looping; and long-text pagination with attribution.

All three JavaScript modules passed `node --check`.

## Browser layout and interaction checks

Chrome rendered the presentation in same-origin frames at each of these exact CSS viewport sizes. These are browser layout checks, not tests on physical phones or projectors.

| Viewport | Current content | Long-content stress case |
| --- | --- | --- |
| 1920 × 1080 | All 23 slides passed | All 61 slides passed |
| 1280 × 720 | All 23 slides passed | All 61 slides passed |
| 1024 × 768 | All 23 slides passed | All 61 slides passed |
| 390 × 844 | All 23 slides passed | All 61 slides passed |
| 412 × 915 | All 23 slides passed | All 61 slides passed |
| 360 × 800 | All 23 slides passed | All 61 slides passed |

The harness traversed complete cycles, measured headings, paragraphs and references against content bounds, confirmed the stage filled its viewport, and checked that visible images were loaded. No clipping or missing-image failures occurred. Long-content fixtures existed only in the scratch preview and are not repository changes.

Home, left-arrow and right-arrow controls passed at all sizes. Space paused the standalone preview. The Refresh button retained the current verse and its paused state. Controls and cursor auto-hiding were observed. The robots meta tag was verified in the browser. Photo originals used for preview matched their existing repository blob hashes.

The cloud browser could not activate fullscreen. The implementation includes both the standard Fullscreen API and a clear operator fallback, but successful F entry and browser Escape exit require checking in the sanctuary's normal desktop browser. Native Safari, Firefox, mobile fullscreen and actual projector readability have not been verified.

The preview renders the repository's small Liquid subset locally; it is not a full Jekyll build. The actual GitHub Pages build remains a deployment check.

## Existing public website

All 35 existing text/source files and the seven locally materialized photo/artwork files match their original GitHub blob hashes. All proposed repository changes are new files under `presentation/`. Public templates, CSS, modules, CSVs, gallery manifest, configuration and navigation are unmodified, so there is no change to the public pages' rendering inputs or script entry points.

The original root test suite reports 26 passed and eight failed. Its files and the production modules it imports are unchanged. Failures include the old Thursday Corporate Prayer expectations, old calendar selectors, and old carousel test assumptions. These pre-existing failures were not corrected as part of this isolated presentation addition. The root annual-holiday checks pass.

## Content and operational limits

The current weekly verse has a reference but no explicit translation label. The presentation preserves labels when supplied and supports the existing settings file's optional `verse.translation` entry, but does not infer a translation.

Expiration follows existing `news_date` settings. An undated announcement or missions item stays active until its existing CSV status or message is changed. New photos must be added to the same gallery manifest used by the public site.

Already loaded data and photos survive temporary connection loss in that browser session. Opening or reloading the page offline is not supported. Computer sleep and operating-system notifications remain outside website control.

## GitHub Pages fit

The implementation is static organizational content, needs no server or paid service, and makes no GitHub API requests while playing. Five-minute reads use browser cache revalidation; transitions run locally. Photos load once per session unless newly added or retried after a failure. No data files or images are duplicated in the proposed commit.

Reviewed official references:

- https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits
- https://docs.github.com/en/site-policy/github-terms/github-terms-for-additional-products-and-features
- https://docs.github.com/en/site-policy/acceptable-use-policies/github-acceptable-use-policies

The existing site's ordinary 1 GB published-size and 100 GB/month soft bandwidth limits still apply. Final compliance also depends on the church's rights to its uploaded content and its total site usage.

## Deployment status

Prepared for review on a separate branch. Production has not been updated with this presentation page.
