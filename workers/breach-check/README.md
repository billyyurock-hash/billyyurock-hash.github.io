# Email breach check Worker

A small Cloudflare Worker that sits between the website's
**Email breach check** page and Have I Been Pwned (HIBP). It keeps the HIBP API
key secret, limits how often it can be used, and returns only breach names,
dates and the kinds of data exposed. It doesn't store or log email addresses.

This folder is not published as part of the website.

## One-time setup

1. **Get an HIBP API key.** Subscribe to the *Core 1* plan (about $4.39/month,
   10 lookups per minute) at <https://haveibeenpwned.com/API/Key>.
2. **Create a free Cloudflare account** at <https://dash.cloudflare.com/sign-up>.
3. **Install Node.js 22 or newer** (Cloudflare's `wrangler` tool needs it; this Mac
   has Node 18). With Homebrew: `brew install node`.
4. **Deploy**, from this folder:

   ```bash
   npx wrangler login
   npx wrangler deploy
   npx wrangler secret put HIBP_API_KEY
   ```

   `deploy` prints the Worker's address, for example
   `https://breach-check.<your-subdomain>.workers.dev`.
5. **Turn the page on:** put that address in the website's `_config.yml` as
   `breach_api`, then push the site.

## Notes

- Rate limits are set in `wrangler.toml`: 3 checks per minute per visitor,
  10 per minute overall (the Core 1 limit).
- If you add a custom domain to the site, add it to `ALLOWED_ORIGINS`
  in `wrangler.toml` and run `npx wrangler deploy` again.
- HIBP's terms require visible attribution with a link to
  haveibeenpwned.com wherever its data is shown. The page includes it.
