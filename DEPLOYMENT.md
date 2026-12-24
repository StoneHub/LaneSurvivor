# Deployment

The game is live at https://lane-survivor.monroes.space, served by Cloudflare as static files. The setup is in `wrangler.jsonc`.

A push to `main` runs `npm test`, then goes live (`.github/workflows/deploy.yml`). The workflow uses two repo secrets, `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.

```bash
npm run site      # the site on this machine, served as Cloudflare serves it
npm run deploy    # test, build and put it live by hand
```

Deploying by hand needs a one-time `npx wrangler@4.171.0 login`. To put the previous version back, run `npx wrangler@4.171.0 rollback`.

## The old address

The game was at https://lane-survivor.web.app until December 2026. That Firebase site now holds one page, `old-site/index.html`, which sends players to the new address and brings their best score and settings along. It only needs deploying again if that page changes:

```bash
firebase deploy --only hosting:game
```
