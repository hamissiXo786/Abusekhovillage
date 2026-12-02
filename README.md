# Abusekho Village website

Static marketing site for **Abusekho Village**, a wedding venue and guesthouse. Weddings lead: couples can enquire about a date for the ceremony and reception, and the guesthouse offers rooms for the wedding party and for any guest who would like a quiet stay.
Plain HTML, CSS and JavaScript. There is no framework and no build step.

> **Status:** Home page complete, in the place's black-and-white branding with real photography. Copy, prices, contact details and testimonials are **placeholders**, and the photos are **stand-ins** (see [Before launch](#before-launch)).

## Run it

JavaScript uses ES modules, which browsers block from `file://`, so serve the folder instead of double-clicking `index.html`:

```bash
npm start
```

Then open <http://localhost:8080>.

## Tests

```bash
npm test          # unit tests: booking validation, message and URL building (Node's built-in runner, no install needed)
npm install       # one-off, installs Playwright for the browser checks
npm run e2e       # layout, accessibility, keyboard, motion, brand-colour, photo, pixel-contrast, positioning/copy (wedding venue first, guesthouse, off-theme wording and invented facts) and GitHub Pages build checks in real Chromium (220+ checks)
npm run e2e:selftest   # proves the brand guard and the copy guard can fail: plants off-brand colours and off-theme words in throwaway copies and requires them to be rejected (~3 min)
```

## What the site does

- **Wedding enquiry first:** the booking bar opens on "Wedding enquiry" (date, guests, ceremony and/or reception), with "Book a stay" (check-in, nights, room) as the second tab.
- **Weddings section:** Ceremony, Reception, Gardens and Catering tabs, each with a photo and a "Check your date" button that pre-fills the form.
- **The Guesthouse section:** Bridal Suite, Double Room and Twin Room cards, rates on request.
- **Also on the page:** welcome, a four-point trust strip, amenities, sample testimonials, two promo banners, a gallery and contact details.
- **No backend:** enquiries open in WhatsApp or email with the message already written.

## What's where

```
index.html                  Home page
assets/css/tokens.css       The whole palette (black, white, greys), type scale, spacing, shadows: re-brand here
assets/css/fonts.css        Self-hosted fonts (latin subset)
assets/css/base.css         Reset, typography, focus styles, utilities
assets/css/components.css   Buttons, header, drawer, footer, form fields, tabs
assets/css/home.css         Section styles for the home page
assets/css/motion.css       Every slide and fade animation, in one place
assets/js/config.js         WhatsApp number, email, phone: edit here first
assets/js/booking-logic.js  Pure, unit-tested logic (validation, messages, URLs)
assets/js/booking.js        Booking bar behaviour
assets/js/tabs.js           Accessible tabs (used by the booking bar and the weddings section)
assets/js/carousel.js       Testimonials carousel (no autoplay)
assets/js/nav.js            Header, mobile drawer, back-to-top
assets/js/reveal.js         Scroll reveals (skipped when the visitor prefers reduced motion)
assets/img/photos/          Stand-in photographs (WebP, two sizes each) + manifest.json
assets/img/CREDITS.md       Photographer, source and licence for every photo
assets/img/                 Favicon, map graphic, share image
tools/make-placeholders.mjs Generates the favicon and the greyscale map graphic
tools/build-pages.mjs       Builds the clean _site/ that GitHub Pages publishes
tools/preview-pages.mjs     Serves _site/ under /Abusekhovillage/ for a local preview
tools/make-og-image.cjs     Regenerates the share image from the hero photo
.github/workflows/          pages.yml (deploy) and ci.yml (tests)
tests/  e2e/                Unit tests and browser checks
```

## Hosting as a claude.ai Artifact

```bash
node tools/build-artifact.mjs   # writes .artifact/ (publishable) and .artifact-test/ (local test copy)
```

The artifact host wraps the page in its own skeleton, so the build strips the document tags and embeds the fonts as data URIs. Nothing else differs from the source site.
To test the built copy under a strict content-security policy: `SITE_ROOT=.artifact-test CSP=1 node e2e/shell.cjs`. Re-run the build after any change, then republish `.artifact/index.html`.

## Motion

All animation lives in `assets/css/motion.css` and `assets/js/reveal.js`.

- **Scroll reveals:** add `data-reveal` to any element. Variants: `data-reveal="left"`, `"right"`, `"scale"`, `"fade"` (default slides up). Siblings stagger automatically, and section headings reveal piece by piece.
- **Load sequence:** header, hero image, hero text, booking card and the mobile action bar.
- **Panels:** tab panels slide in the direction of travel. The drawer links, validation errors and the booking summary also slide and fade.
- **Rules:** only `transform` and `opacity` animate, so nothing shifts the layout. Everything is skipped for visitors who prefer reduced motion. Content stays visible if scripts fail.
- **Keep the headline sliding, not fading.** Browsers ignore an element that fades up from `opacity: 0` when picking the Largest Contentful Paint, which cost 1.3 s of LCP when tried. `e2e/motion.cjs` guards this.

## Hosting on GitHub Pages

The site is published by GitHub Actions to **https://hamissixo786.github.io/Abusekhovillage/**.

**One-time setup (about a minute, three clicks):**
1. **Settings > Branches > Default branch**: switch it to `main`. Pages only deploys from the default branch unless you change the `github-pages` environment rules.
2. **Settings > Pages > Build and deployment > Source**: choose **GitHub Actions**.
3. Open the **Actions** tab, pick **Deploy to GitHub Pages** and click **Run workflow**. After this it runs by itself on every push to `main`.

Until step 2 is done the deploy workflow fails at "Set up Pages" with "Get Pages site failed ... Pages enabled": that is expected, not a bug.

How it works:
- `tools/build-pages.mjs` copies only the website files into `_site/` (no tests, tools, README or credits), makes the share-image and canonical URLs absolute, adds `404.html`, `robots.txt` and `.nojekyll`.
- `.github/workflows/pages.yml` runs the unit tests, builds, and deploys `_site/`. `.github/workflows/ci.yml` runs every browser check on pull requests and on `main`.
- Preview locally exactly as Pages will serve it: `npm run preview:pages`, then open <http://localhost:8081/Abusekhovillage/>.

**The site is hidden from search engines for now** (a `noindex` tag and `robots.txt` that blocks crawling), because it still has placeholder content. Anyone with the link can still open it. When the content is real, go to **Settings > Secrets and variables > Actions > Variables**, add `SITE_INDEXABLE` = `true`, and re-run the workflow. That switches on indexing and publishes a `sitemap.xml`.

**Custom domain:** add a file named `CNAME` containing the domain (for example `www.abusekhovillage.co.za`) to the repository root, set the same domain under **Settings > Pages**, and point your DNS at GitHub Pages. The build copies `CNAME` into the site. Set `SITE_URL` to the new address in `pages.yml` so canonical and share URLs use it.

## How the booking bar works

There is no backend. The visitor picks **Wedding enquiry** or **Book a stay**, fills three fields, and the form validates inline.
A summary step shows the exact message and offers **Send on WhatsApp**, **Send by email** (both open with the message already written) and **Copy message** for devices where neither opens.
Buttons elsewhere on the page ("Plan your wedding", "Check your date", "Enquire") preselect the matching option in the bar.

## Before launch

Replace the placeholders. Search for `Your Street`, `27000000000`, `abusekhovillage.example` and `Sample testimonial`.

- [ ] **Contact details**: `assets/js/config.js`, plus the phone, email, WhatsApp and address that are repeated in `index.html` (drawer, contact section, footer, no-JS note). The `+27` number is a placeholder, not an assumption about your country.
- [ ] **Photos**: the 16 photos in `assets/img/photos/` are **stand-ins** from Pexels (free for commercial use) chosen to suggest a Southern African setting. They are not photographs of Abusekho Village, and a few interiors and halls look generic or non-regional. Replace them with real photos: drop in files with the same names and pixel sizes (hero 1920×1080 and 960×540; others 1200×900 and 600×450, WebP) and update that slot in `manifest.json` and `CREDITS.md`. Budgets: hero ≤ 170 KB, others ≤ 110 KB (`npm run e2e` enforces them). Then run `npm run og` to regenerate the share image (`assets/img/og-image.jpg`) from the new hero. The hero also has a 9:16 portrait crop (`hero-portrait-720/1080.webp`) for phones: re-crop it from your new photo too.
- [ ] **Photo credits**: one photographer name (venue-ceremony) was confirmed from a single source, so check it on the Pexels page. Credits are not legally required but are kept in `CREDITS.md`.
- [ ] **Prices**: room cards say "Rates on request". Replace with real prices when you have them.
- [ ] **Claims to confirm**: every statement about the place in `index.html` is a placeholder until the owner checks it. Confirm or remove each of these:
  - Ceremony and reception are on the same grounds.
  - The guesthouse has rooms for the wedding party and welcomes ordinary guests for a quiet stay.
  - Help with planning and set-up from the team.
  - Parking for the wedding party and guests, and clear directions for arrivals.
  - Backup power ("Reliable power").
  - Wi-Fi for guests and suppliers.
  - Secure grounds with controlled access.
  - Ceremony space, reception hall, gardens and photo spots, catering and menu help, sound and lighting on request, dietary needs welcomed, evening lantern lighting.
  - Venue details: seating is set out for the ceremony, the ceremony space is open-air, table layouts are flexible, the gardens are landscaped with paths and shady corners, there is space for guests to mingle, tables, linen and place settings are available, and the venue also hosts other celebrations.
  - The Bridal Suite has "generous space".
  - Room features: Bridal Suite (large bed, private bathroom), Double Room (double bed, quiet and comfortable), Twin Room (2 beds, good for friends or family).
  - The nights offered in the "Book a stay" form (1 to 5 and 7).
- [ ] **Testimonials**: sample text. Use real, permissioned reviews.
- [ ] **Footer**: remove the "Placeholder content" line. Add real social links (currently generic `facebook.com` / `instagram.com`).
- [ ] **Share image**: `og:image` and the JSON-LD `image` must be **absolute URLs** once the domain is known. Add `og:url`, a canonical link, and your address and phone to the JSON-LD.
- [ ] **Hosting**: serve with long cache lifetimes for `/assets/` (Lighthouse flags this on the dev server) and gzip/brotli.

## Brand

Primary and secondary brand colours are **black and white**. The interface uses only black, white and neutral greys, with every colour defined in `assets/css/tokens.css`. Only the error red and success green are coloured, and only for form states. Photos keep their natural colour.
Primary buttons are black on light surfaces and white on dark ones, and the focus ring flips the same way. `e2e/brand.cjs` fails if any colour appears in the UI or CSS (in any syntax: hex, rgb, hsl, oklch, named), including in hover/focus states, pseudo-elements and the map graphic. `e2e/contrast.cjs` measures the real contrast of white text over the photos at six screen sizes.

## Quality bar (checked on this build)

- Lighthouse with compression on (as any real host serves it): mobile 100 / 100 / 100 / 100, desktop 98 / 100 / 100 / 100, First Contentful Paint 0.9 s. Against the plain uncompressed dev server the simulated scores read lower (mobile 99, desktop 86) because the CSS is sent raw; that is a property of the server, not the site. Re-measure with `GZIP=1` in the test server (`e2e/lib.cjs`).
- axe-core: 0 violations across default, mobile, drawer-open, validation-error, summary and tab states.
- WCAG: AA text contrast, 3:1 control boundaries, 44 px touch targets, visible focus, skip link, reduced-motion support, keyboard-operable tabs, drawer and carousel.
- No third-party requests (fonts are self-hosted).

## Next phases

A Weddings page (packages and an enquiry form), a Guesthouse page with a detail page for each room, a Gallery with a lightbox and a Contact page. They will reuse the same header, footer, tokens and components.
