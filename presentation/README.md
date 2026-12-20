# Before-service presentation

Open `https://growbelievechange.com/presentation/` after deployment. The page has its own layout, uses the whole browser viewport, and requests no authentication. It is deliberately absent from the website navigation. Its robots meta tag requests `noindex, nofollow, noarchive`; `sitemap: false` also excludes it if a sitemap plugin is added later. The address is public, not private or access-controlled.

Press **F** or use the Fullscreen button to enter fullscreen. Browsers require a user gesture; fullscreen cannot start automatically. **Escape** keeps its standard browser behavior. Some mobile browsers provide fullscreen only through their own menus.

| Control | Action |
| --- | --- |
| F | Toggle fullscreen |
| Space | Pause or resume, retaining the time left on the slide |
| Right arrow / Left arrow | Next / previous slide |
| Home | Return to the welcome slide |
| R | Refresh data immediately |

Controls and the cursor hide after five seconds of inactivity. Moving the pointer, touching the screen, or focusing a control makes the controls visible. Browser tabs that are hidden suspend playback; a manually paused presentation stays paused when returning to the tab. Reduced-motion settings disable slide transitions.

## Editing content

Continue editing the existing website files. No separate presentation data needs maintenance.

| Existing source | Presentation content |
| --- | --- |
| `homepage.md` through the generated home page | Welcome title, location line, tagline and branding |
| `church/verseoftheweek.csv` | Verse text and full scripture reference, including any translation label |
| `church/news.csv` | Active announcements and monthly missions information |
| `church/events.csv` | Meetings, dated events, annual holidays, and dated cancellation overrides |
| `church/church-info.csv` | Display labels, locations, end times, dates and related-news settings |
| `photos/gallery/photos.json` and the listed images | Photos and photo order, matching the public gallery |

Keep translation attribution in the scripture reference, for example `1 John 4:9 (ESV)`. The existing optional settings file also accepts `verse.translation,ESV`. The presentation never guesses a translation. The current reference does not contain a translation label, so none is invented.

Active news with `news_date.EXACT TITLE,YYYY-MM-DD` disappears after that date, following the public home bulletin's rule. Related news identified by `news_event.EXACT TITLE,EXACT EVENT TITLE` is omitted while its event is covered by the upcoming schedule, including cancellations. Titles containing missions, outreach, or tithe supply the missions slide. Change the existing monthly missions announcement as usual; the current data does not encode a month or expiry for that item.

For a photo to appear, add its exact filename to the existing `photos/gallery/photos.json`, just as for the main gallery. Uploading an unlisted file alone does not add it to either gallery. New listed photos are incorporated at the next refresh. Portrait and landscape photos retain their proportions. Dedicated photo slides contain the whole image, with empty margins where needed. Every loaded photograph appears once in manifest order in one continuous gallery block after the text slides. Text slides use the royal purple background, keeping all photographs together. Manual backward navigation can revisit photos.

## Rotation and updates

Verse: 15 seconds. Photos: 5 seconds each. Welcome, news, event groups, highlighted announcements, dated special events, cancellations and missions: 10 seconds each.

The photos play together in one gallery block at the end of each presentation cycle. The verse returns after every three announcement/event groups and at the end of the update sequence, before the gallery. Long text is split into consecutive pages with the same attribution and fitted to the available space. Playback repeats indefinitely.

The presentation uses the existing `upcomingDays` helper: New York's current civil date through seven days ahead, inclusive. At most ten event occurrences are included; cancellations take priority when the period is busy. Events are grouped by date, at most three per slide. Both a canceled regular meeting and its replacement event can appear together.

The page checks the existing website files every five minutes using conditional browser revalidation. Slide transitions make no data requests. A source that temporarily fails or contains invalid data retains its last successfully parsed content; an intentionally empty source clears its content. Loaded photos stay in memory and are not fetched anew for each rotation. Newly requested photos preload and decode before becoming eligible for display. Failed images are skipped and retried during the next refresh. Changes reconcile with the current slide and countdown instead of restarting at the welcome slide. New York date rollover is checked every minute.

This is not an offline-installed app. A fresh page load needs connectivity; an already loaded presentation can continue through temporary interruptions. Keep the service computer awake and disable unrelated operating-system notifications before projection.

## Files and checks

All additions are contained in `presentation/`. No existing website files, data or navigation are changed.

Run `node --test presentation/tests/*.test.mjs` from the repository root. See `TESTING.md` for the recorded pre-deployment results and remaining checks.

The page uses standard static HTML, CSS and JavaScript with no backend, database, third-party scripts, paid services or GitHub API calls at runtime. GitHub Pages' usual limits still apply, including its 100 GB/month soft bandwidth limit and 1 GB published-site limit. Keep photo sizes sensible if the gallery grows. The five-minute checks do not trigger website builds.
