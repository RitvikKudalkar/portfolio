# portfolio

A personal portfolio styled like a code editor: section "file" tabs, a line-number gutter, a status bar, and an ASCII contour field that reacts to the cursor.

Plain HTML, CSS and JS in `public/`. There is no build step. Open `public/index.html`, or serve the folder:

```sh
npx serve public
```

- `public/index.html`: content (work list, stack, contact)
- `public/styles.css`: theme tokens at the top (dark and light)
- `public/main.js`: ASCII field, gutter, status bar, tabs, theme toggle

## Deploy

Hosted on Cloudflare Workers (static assets, no domain). Deploy with:

```sh
npx wrangler deploy
```
