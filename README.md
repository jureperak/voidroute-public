# voidroute-public

Static site for https://voidroute.dev, served by GitHub Pages from `main`.

Files: `index.html` (Croatian), `en/index.html` (English, generated), `sitemap.xml`, `robots.txt`, `CNAME`, `assets/`.

**Edit only `index.html`.** Every text there has its English version in `data-en`. Then rebuild the English page and commit both:

```sh
node tools/build-en.mjs
```

The English title, description and structured data are in that script. It stops with an error if a text has no translation.

## Logo

In `assets/`. The symbol is the logo's V, with its orange line turning into an r:

- `logo.svg`: full logo, transparent, for dark backgrounds (site header)
- `logo-full.svg`, `logo-full.png`: full logo on the dark background (the PNG is the link preview)
- `logo-mark.svg`: only the symbol, transparent
- `logo-icon.svg`, `logo-icon.png`: the symbol on a dark square, for profile pictures
- `favicon.svg`, `apple-touch-icon.png`: browser tab (same symbol, thicker lines) and phone home screen

## Contact form

`worker/` is a Cloudflare Worker. It checks the form, verifies Cloudflare Turnstile, and emails the message to `info@voidroute.dev` through Resend, with the visitor as the reply address. It stores nothing. The page finds it through `data-endpoint` and `data-sitekey` on the form in `index.html`; if either is empty, the form stays off and shows the phone number and email instead.

```sh
cd worker
npm ci
npm test
npx wrangler login
npx wrangler deploy
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put TURNSTILE_SECRET
```

The Worker is deployed by hand; pushing to `main` publishes only the page.
