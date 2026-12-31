# voidroute-public

Static site for https://voidroute.dev, served by GitHub Pages from `main`.

Files: `index.html` (single page, Croatian default, English toggle), `sitemap.xml`, `robots.txt`, `CNAME`, `assets/`.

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
