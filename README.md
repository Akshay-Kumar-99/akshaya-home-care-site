# Akshaya Home Care website

A one-page website for Akshaya Home Care (fridge and washing machine repair, Thiruvanmiyur). It's built for phones first. Every button is a plain Call or WhatsApp link, so the page still works with JavaScript switched off.

Only the `site/` folder goes live. Everything else here (brand files, tests, tools, `node_modules`) stays on your computer.

```
site/              the live website (this folder is uploaded to Cloudflare)
  index.html       the whole page: text, styles, illustration and script
  fonts/           Fraunces (headings) and DM Sans (text) font files and their licences
  logo-*.webp      the logo in the header and footer
  favicon.png, apple-touch-icon.png, og-image.png   icons and the link-preview image
  site.webmanifest, robots.txt, sitemap.xml, _headers
brand/             the original logo file (not uploaded)
tests/             checks you run before publishing
tools/             the script that builds the logo files, icons and preview image
```

## Look and feel

The design takes its colours from the logo. In `site/index.html` they're set once at the top of the `<style>` block (`:root`):

| Name | Colour | Used for |
| --- | --- | --- |
| `--ink` | `#15120e` warm black | text only (no dark backgrounds) |
| `--cream` | `#faf6ee` | hero, "What we repair", "Brands we service", booking panels, footer |
| `--gold` | `#c9a35f` | Call buttons, thin lines, ornaments, the toolbox |
| `--gold-light` | `#e2c58a` | the timeline line in "How a visit works" |
| `--gold-deep` | `#8a6418` | gold text, icons and line art ("at your home", step numbers) |
| `--green` | `#128541` | WhatsApp buttons only |

The whole page is light: a white header, a cream hero, then white and cream sections in turn down to a cream footer. Sections are white by default; `section band` makes one cream.

Headings use Fraunces and body text uses DM Sans. Both are self-hosted in `site/fonts/`, so the page makes no requests to Google Fonts or other sites.

## Changing your details

Open the files in any text editor (VS Code, Notepad) and use **Find and Replace** (Ctrl+H) across the files listed. Then run the checks and redeploy (see below).

### Business name

The site uses **Akshaya Home Care**, the name on the Google Business Profile. It must match the profile exactly. If the profile name ever changes, replace `Akshaya Home Care` in `site/index.html`, `site/site.webmanifest`, `tools/make-images.mjs` and `tests/check.mjs`. Also replace `Akshaya%20Home%20Care` in the booking form's Send link in `site/index.html`, then rebuild the images (see "Logo and images").

### Phone number

Calls and WhatsApp both use **+91 98414 59657**. It's written in two forms. Replace each form with the new number in the same form:

| Find | Replace with (example for 94440 12345) | Where |
| --- | --- | --- |
| `919841459657` | `919444012345` | `site/index.html`: 5 `tel:` links (header icon, header pill, hero Call button, Contact > Phone, mobile bottom bar) and 5 `wa.me` links (hero WhatsApp button, booking form Send button, Contact > WhatsApp, mobile bottom bar, desktop floating button). Also `tests/check.mjs`, lines 13 and 14. |
| `98414 59657` | `94440 12345` | `site/index.html`: header pill and hero button text ("Call 98414 59657"), Contact > Phone and Contact > WhatsApp text ("+91 98414 59657"), and `"telephone"` in the JSON-LD block in `<head>`. |

**If WhatsApp ever uses a different number from calls**, change only the `wa.me/91…` links and the number shown under Contact > WhatsApp. Leave the `tel:` links alone.

The booking form reads its WhatsApp number from the Send button's link, so there's no separate number to change in the script.

### Working hours

Monday to Saturday 9 am to 8 pm, Sunday 9 am to 2 pm. They appear in two places:

- `site/index.html`, Contact > Hours: `Mon to Sat, 9 am to 8 pm` and `Sunday, 9 am to 2 pm`
- `site/index.html`, JSON-LD `"openingHours": ["Mo-Sa 09:00-20:00", "Su 09:00-14:00"]`. Use two-letter days and 24-hour times.

Keep both in step with the hours on the Google Business Profile.

### Areas covered

- `site/index.html`, Contact > Areas we cover: one `<li>` per area (keep `<li class="more">and surrounding areas</li>` last)
- `site/index.html`, JSON-LD `"areaServed": [...]`

### Google Business Profile link

`https://share.google/2Ujq9Sc1WljN66krr` appears in two places in `site/index.html`: the **Open in Google Maps** button and `"sameAs"` in the JSON-LD block. Replace both if the link changes.

### When you buy a domain (SITE_URL)

The site assumes it lives at `https://akshaya-home-solutions.pages.dev`. Replace that text with your domain (for example `https://www.akshayahomecare.in`) in:

- `site/index.html`: canonical link, `og:url`, `og:image`, `twitter:image`, and the JSON-LD `@id`, `url`, `image` and `logo` (8 places)
- `site/robots.txt` (Sitemap line)
- `site/sitemap.xml` (`<loc>`; also update `<lastmod>`)
- `tests/serve.mjs` (`SITE_URL`, used for local testing only)

Then add the domain in the Cloudflare dashboard: Workers & Pages > your project > Custom domains.

### Logo and images

The logo comes from `brand/logo-original.png`. To use a new logo, replace that file (keep a white background), then run:

```
node tools/make-images.mjs
```

This rebuilds the following from the logo and the page's line-art illustration:

- the logo on white, cropped automatically to the artwork: `logo-104.webp` and `logo-160.webp` for the header, and the full-size `logo-288.webp`. The footer uses `logo-160` and `logo-288`, blended into the cream background.
- `favicon.png` and `apple-touch-icon.png`, the logo on white
- `og-image.png`, the preview shown when the link is shared on WhatsApp or Facebook (cream, like the hero)

Logos, icons and fonts are cached for a year (see `site/_headers`). If you replace an image and visitors keep seeing the old one, rename the file and update its references.

## Checking the site on your computer

One-time setup (needs Node.js):

```
npm install
npx playwright install chromium
```

Run the site locally and check it:

```
npm run serve                  # serves site/ at http://localhost:8080/
npm test                       # in a second terminal: all checks plus screenshots
```

To try it on your phone, connect the phone to the same Wi-Fi and open `http://<this PC's IP>:8080/`. In Chrome on the PC, press F12 and then Ctrl+Shift+M for phone view. Set the zoom to 100%: "Fit to window" shrinks everything and makes the page look smaller than it really is.

The checks cover:
- no sideways scrolling from 320 px to desktop;
- both hero buttons visible on a 360×640 phone without scrolling;
- every Call and WhatsApp link using the right number;
- the exact WhatsApp message the form builds, and the form's empty-field message;
- the sticky bottom bar: hidden at first, never covering the Send button or footer;
- logos loading, tap target sizes and minimum text size;
- the page with JavaScript switched off.

Screenshots are saved in `tests/screenshots/`.

To check the live site instead: `node tests/check.mjs https://akshaya-home-solutions.pages.dev/`

Lighthouse (mobile):

```
node tests/serve.mjs 8081 --local-urls
npx lighthouse http://localhost:8081/ --form-factor=mobile --output=html --output-path=tests/lighthouse/local
```

`--local-urls` points the canonical link at localhost. Without it, Lighthouse's SEO check marks the canonical as "points to a different domain" when you test locally.

## Publishing (Cloudflare Pages, free plan)

First time only:

```
npx wrangler login
npx wrangler pages project create akshaya-home-solutions --production-branch main
```

Every time you change something:

```
npx wrangler pages deploy site --project-name akshaya-home-solutions --branch main
```

The live address is `https://akshaya-home-solutions.pages.dev`. After deploying, run the checks against it (see above).
