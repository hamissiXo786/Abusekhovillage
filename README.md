# Abusekho Village website

Static marketing site for **Abusekho Village**: student accommodation (room enquiries) and venue hire for weddings and events.
Plain HTML, CSS and JavaScript. There is no framework and no build step.

> **Status:** Home page complete. All copy, prices, contact details, testimonials and imagery are **placeholders** (see [Before launch](#before-launch)).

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
npm run e2e       # layout, accessibility, keyboard and interaction checks in real Chromium (100+ checks)
```

## What's where

```
index.html                  Home page
assets/css/tokens.css       Colors, type scale, spacing, shadows: change the brand here
assets/css/fonts.css        Self-hosted fonts (latin subset)
assets/css/base.css         Reset, typography, focus styles, utilities
assets/css/components.css   Buttons, header, drawer, footer, form fields, tabs
assets/css/home.css         Section styles for the home page
assets/css/motion.css       Every slide and fade animation, in one place
assets/js/config.js         WhatsApp number, email, phone: edit here first
assets/js/booking-logic.js  Pure, unit-tested logic (validation, messages, URLs)
assets/js/booking.js        Booking bar behaviour
assets/js/tabs.js           Accessible tabs (used by the booking bar and the venue section)
assets/js/carousel.js       Testimonials carousel (no autoplay)
assets/js/nav.js            Header, mobile drawer, back-to-top
assets/js/reveal.js         Scroll reveals (skipped when the visitor prefers reduced motion)
assets/img/                 Placeholder illustrations: swap for real photos
tools/make-placeholders.mjs Generates the placeholder illustrations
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

## How the booking bar works

There is no backend. The visitor picks **Student room** or **Venue hire**, fills three fields, and the form validates inline.
A summary step shows the exact message and offers **Send on WhatsApp**, **Send by email** (both open with the message already written) and **Copy message** for devices where neither opens.
Buttons elsewhere on the page ("Enquire", "Check your date") preselect the matching option in the bar.

## Before launch

Replace the placeholders. Search for `Your Street`, `27000000000`, `abusekhovillage.example` and `Sample testimonial`.

- [ ] **Contact details**: `assets/js/config.js`, plus the phone, email, WhatsApp and address that are repeated in `index.html` (drawer, contact section, footer, no-JS note). The `+27` number is a placeholder, not an assumption about your country.
- [ ] **Photos**: replace the files in `assets/img/` (keep the names, or update the `<img src>`), and set real `alt` text. Use ~1200×900 WebP/JPEG; keep the hero under ~200 KB.
- [ ] **Prices**: room cards say "Rates on request". Replace with real prices when you have them.
- [ ] **Claims to confirm**: security, Wi-Fi, laundry, parking, backup power, "easy to reach", lease lengths (6/10/12 months), room features.
- [ ] **Testimonials**: sample text. Use real, permissioned reviews.
- [ ] **Footer**: remove the "Placeholder content" line. Add real social links (currently generic `facebook.com` / `instagram.com`).
- [ ] **Share image**: `og:image` and the JSON-LD `image` must be **absolute URLs** once the domain is known. Add `og:url`, a canonical link, and your address and phone to the JSON-LD.
- [ ] **Hosting**: serve with long cache lifetimes for `/assets/` (Lighthouse flags this on the dev server) and gzip/brotli.

## Quality bar (checked on this build)

- Lighthouse, mobile: Performance 100, Accessibility 100, Best Practices 100, SEO 100. Desktop: 92 / 100 / 100 / 100.
- axe-core: 0 violations across default, mobile, drawer-open, validation-error, summary and tab states.
- WCAG: AA text contrast, 3:1 control boundaries, 44 px touch targets, visible focus, skip link, reduced-motion support, keyboard-operable tabs, drawer and carousel.
- No third-party requests (fonts are self-hosted).

## Next phases

Student Rooms listing and detail pages, Venue Hire page (packages, capacity, enquiry form), The Village (about), Gallery with lightbox, Blog, Contact page. They will reuse the same header, footer, tokens and components.
