# rpy3.com

Writing and tools by Bikram Dahal. Styled to match [tools.rpy3.com](https://tools.rpy3.com):
paper and ink, one blue, Archivo condensed for headlines, IBM Plex Mono for labels.

No framework: `scripts/build.mjs` turns `content/` and `static/` into `public/` in well under a second.

```
content/posts/*.md   posts            -> /posts/<slug>
content/pages/*.md   about, contact   -> /pages/<name>/
content/tools.json   the Tools index  -> home page and /tools/
content/products.json  Products (Docsumo, attest_tag, Attest Law) with walkthrough links -> home page
static/              media, fonts, icons, style.css, app.js, _headers, _redirects
config.js            name, menu, contacts
```

Also generated: `/category/<c>/`, `/categories/`, `/tag/<t>/`, `/tags/`, `/rss.xml`, `/sitemap.xml`,
`/robots.txt`, `/404.html`. Post and tag URLs are the same ones the old Gatsby site used.

## Write a post

Add `content/posts/YYYY-MM-DD---name.md`:

```yaml
---
title: "Title"
date: "2026-12-08T10:00:00.000Z"
template: "post"
draft: false
slug: "url-slug"
category: "tooling"
tags: ["tag-one", "tag-two"]
description: "One or two sentences for the index, feeds and link previews."
socialImage: "/media/picture.jpg"
---
```

Images go in `static/media/` and are linked as `/media/<file>`.

## Tools

`content/tools.json` holds each tool's name, summary, tags and icon (`static/icons/<id>.png`).
At build time versions, dates and sizes are refreshed from `https://tools.rpy3.com/releases.json`;
if that fetch fails the stored values are used. To add a tool, add an entry and its icon here after
publishing it on tools.rpy3.com (see `PUBLISHING.md` in the flow_ai repo).

## Newsletter

"Notes from a CTO" lives on Substack (`newsletter` in `config.js`). The home page lists the latest
issues from `https://bkrm.substack.com/feed` at build time, and the header's Subscribe button points
to the Substack signup. Publish a new issue there, then rebuild (any push) to show it here.

## Run it locally

```bash
npm install
npm run dev        # build, then serve on http://localhost:8788
```

## Deploy

Cloudflare Pages project `bkrm-blog` (rpy3.com) builds from the `master` branch.
Build command `npm run build`, output directory `public`, Node version from `.nvmrc`.

`www.rpy3.com` is redirected (301, path kept) to `rpy3.com` by a small Worker,
`workers/www-redirect`, on the route `www.rpy3.com/*`. Deploy it with
`cd workers/www-redirect && npx wrangler deploy`.
