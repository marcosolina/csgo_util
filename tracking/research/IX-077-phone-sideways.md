# IX-077 The replay page on a phone held sideways

## Question

Why is the map so small on a phone held sideways (Marco's find of 2026-12-17, a Nuke replay in Safari on his iPhone, IX-062), how much larger can it be, which layout gets there, and what Safari on an iPhone adds (its bars, the notch, the light bands he saw)?

## Short answer

Every map we play is wider than tall by at most 1.73 (Nuke), while a phone held sideways is about 2.2 times wider than tall, so the map is always limited by the height, and today the header (48 px), the paddings (32 px) and the controls in two rows (98 px; 237 px under 600 px wide) take 47% of an 844 by 390 screen's height: the map gets 204 px of 390. Moving the controls into a column beside the map, and the header's back button and title into that column, gives the map 2.0 times its size at 844 by 390 and 2.4 times at about 750 by 340 (what Safari leaves with its bar and the notch), nearly as much as controls drawn over the map (2.1 and 2.6 times) without hiding them or covering the map; one compact row of controls gives 1.7 and 2.0 times. On the smallest iPhones held sideways (568 by 320) the map is 12 px high today. An iPhone cannot take a page full screen (the Fullscreen API works on videos only), so Safari's bar stays; a home screen icon opens the site without it (the manifest already asks for `standalone`). The light bands were not reproduced in Chromium (the page is exactly the window, its background dark): a screenshot from the iPhone is needed.

## Findings

### Today's layout

`ReplayContent.tsx` is a column exactly the window's height (`100dvh`): the AppBar (dense toolbar, 48 px: the back button, the map and file name), a padded box (16 px from 600 px wide, 8 px under), and `ReplayViewer`: the note, the canvas taking what is left, the controls. `PlaybackControls.tsx` is a MUI Grid: from 600 px wide (`sm`) play, round and clock, the timeline, the speeds and Share on one line, the round buttons on a second line; under 600 px play, round and clock, then the timeline, the speeds and the rounds each on a line of their own (237 px).

Measured in Playwright's Chromium, as a phone (touch, pixel ratio 3), Nuke 2026-12-14 and Mirage 2024-08-05 (both 15 rounds), the canvas's box:

| Screen | Header | Controls | Map's box | Map's share of the height |
|---|---|---|---|---|
| PC 1920 by 1080 | 48 | 95 | 1888 by 897 | 83% |
| Phone upright 390 by 844 | 48 | 237 | 374 by 536 | 64% |
| Sideways 844 by 390 (iPhone 12 to 16) | 48 | 98 | 812 by 204 | 52% |
| Sideways 750 by 340 (the same in Safari, its bar and the notch taken) | 48 | 98 | 718 by 154 | 45% |
| Sideways 932 by 430 (the Max and Plus models) | 48 | 98 | 900 by 244 | 57% |
| Sideways 667 by 375 (iPhone SE) | 48 | 98 | 635 by 189 | 50% |
| Sideways 568 by 320 (the smallest) | 48 | 237 | 552 by 12 | 4% |

The page fits the window exactly in every case (`scrollWidth` and `scrollHeight` equal to the window), and its background is dark (`#121212` on the body, the html transparent, so the body's colour fills the canvas around it).

### The map is limited by the height

The map is fitted to the area of play (IX-054) with room above for the names (`labelInsets`: about 30 px on a small canvas). The areas of play of eight maps, width over height: Dogtown 0.81, Inferno 1.02, Lake 1.06, Mirage 1.11, Bank 1.16, Rush 1.38, Chalice 1.39, Nuke 1.73. A phone held sideways is 2.2 (844 by 390) to 2.6 (750 by 340) times wider than tall, so the map never reaches the sides: on Nuke it is drawn 293 by 169 px in a box 812 px wide.

What the map would get, by the same fit (the names' room included), per layout; the factor is against today's size. Corrected after iteration 10's first evaluation: this model always takes the names' room, which the page takes only where players stand near an edge, so it put today's maps smaller than they are; measured against today's page, the column gives 1.74 to 1.98 times at 844 by 390 and 2.07 to 2.37 times at 750 by 340:

| Layout | 844 by 390 | 750 by 340 | 667 by 375 |
|---|---|---|---|
| Today | Inferno 173 by 169, Nuke 293 by 169 | Inferno 122 by 119 | Inferno 160 by 156 |
| One compact row of controls under the map, no header (44 px) | 1.70 times | 1.99 times | 1.76 times |
| A column of controls beside the map (210 px), no header | 2.01 times | 2.43 times | 2.09 times |
| The controls over the map, hidden while playing | 2.10 times | 2.56 times | 2.18 times |

With the column every map still fits its width (Nuke 587 by 339 in a box 618 px wide at 844 by 390).

### The column's room

In a column about 210 px wide and 374 px high (844 by 390) or 324 (750 by 340): the back arrow, the map's name and Share on one line (40 px); play, the round and the clock (48 px); the timeline (32 px); the five speeds (0.5x to 8x, about 38 px each, 190 px; 32 px); the round buttons five to a line (36 px wide, 31 px high), 15 rounds in 3 lines (about 100 px), a 24 round game with overtime (30) in 6 lines (about 200 px), which scroll inside the column when there is no room. The file's name is left out (it is in the address, and the Dem files page shows it).

### The names on a small map

The dots, names and icons follow the canvas's smaller side (`dotRadius`: the smaller side over 110, at least 4 px; the names at least 10 px), so on a 204 px canvas they are at their smallest and still large against the map: names of nearby players pile up. A map twice as large keeps the same 10 px names over twice the room. The room kept above for them (IX-058's note) falls from 15% of the height to 9%.

### Safari on an iPhone held sideways

- **Its bar.** Held sideways, Safari keeps its address bar at the top while the page does not scroll; the page cannot hide it. `100dvh` (supported since iOS 15.4) is the height under the bar, which the page already uses.
- **Full screen.** `requestFullscreen` works on iPhones for video elements only, iOS 26 included (WebKit bug 206854; Apple turned it off again in Safari 17.4 after a beta), so a full screen button is not possible. A site opened from a home screen icon has no Safari bar: `manifest.json` already says `display: standalone`.
- **The notch.** Without `viewport-fit=cover` (the UI's `ui.html` has `width=device-width,initial-scale=1`), Safari keeps the page out of the notch's side (and the other side alike), and fills those bands with the page's background colour, the body's here, which is dark. With `cover` the page would reach under them and pad its own content with `env(safe-area-inset-*)`, which several WebKit bug reports of 2025 and 2026 say Safari 26 does not always respect; the width it would win is not what the map lacks.
- **The light bands Marco saw** below the page and at its right are a bug of Chrome for iPhone, not of the page or of Safari (found on 2026-12-22 with two test pages on his iPhone XS Max, iOS 18.7.12, Chrome 159). Held sideways, Chrome moves one of its toolbars to the right side but still takes it off the height: it tells the page 808 by 284 while 784 by 352 can be seen, in every measure a page can ask for (`innerWidth` and `innerHeight`, `visualViewport`, `vh`, `svh`, `dvh`, `lvh`; `viewport-fit=cover` changes nothing). So the page stops short of the bottom, its right edge is under the toolbar, and the grey around it is Chrome's own. In Safari the same page is right ("in safari works great"). Left as it is at Marco's word ("If it is a chrome bug let's leave it"): a page cannot know the difference without guessing the browser.

## Options

| Option | The map at 844 by 390 / 750 by 340 | For | Against |
|---|---|---|---|
| A. A column of controls beside the map, the header's back button and title in it | 2.0 / 2.4 times | Controls always visible, nothing over the map, one layout rule (a phone held sideways), the rest of the page unchanged | A second arrangement of the controls to keep working; long games' rounds scroll in the column |
| B. The controls over the map, hidden while playing (as a video player) | 2.1 / 2.6 times | The largest map | A tap to see the controls, a timer to hide them, controls over the players when shown; touch handling and its tests |
| C. One compact row under the map, no header (rounds in a menu or a scrolling row) | 1.7 / 2.0 times | Closest to today | A smaller gain; the rounds hidden in a menu or scrolled sideways |

## Recommendation

Option A, for a window held sideways and at most 500 px high (a phone; tablets and PCs keep today's page): the map takes the full height on the left, the controls a column of about 210 px on the right, with the back arrow, the map's name and Share at its top and the round buttons filling the rest, scrolling when they do not fit. The page stays exactly the visible window (`100dvh`), and turning the phone switches between the two layouts without a reload. Leave `viewport-fit` as it is. Ask Marco for a screenshot of the light bands before planning a fix for them. The suite's phone project turned sideways (844 by 390) checks the new layout.

## Open points

None left. The light bands are Chrome's (above), and Marco checked the page held sideways in Safari on his iPhone on 2026-12-22.

## Sources

- The page's code: `services/IxigoUi/src/reactapp/src/contents/replay/ReplayContent.tsx`, `ReplayViewer.tsx`, `PlaybackControls.tsx`, `canvas/drawPlayers.ts` (`dotRadius`, `labelInsets`), `src/main/resources/static/ui.html`, `public/manifest.json` (read 2026-12-18).
- Measurements: throwaway Playwright scripts on the local stack with iteration 9's build, 2026-12-18.
- [caniuse, Element.requestFullscreen](https://caniuse.com/mdn-api_element_requestfullscreen) and [WebKit bug 206854](https://bugs.webkit.org/show_bug.cgi?id=206854) (the Fullscreen API on iPhone), checked 2026-12-18.
- [Designing Websites for iPhone X](https://webkit.org/?p=7929) (WebKit: the safe areas filled with the page's background), checked 2026-12-18.
