// Builds rpy3.com into public/.
//
//   content/posts/*.md   -> /posts/<slug>          (same URLs the old Gatsby site used)
//   content/pages/*.md   -> /pages/<name>/
//   content/tools.json   -> home page "Tools" index and /tools/ (versions refreshed from
//                           tools.rpy3.com/releases.json when the network is there)
//   static/**            -> copied as is (media, fonts, icons, css, js)
//
// Also writes /category/<c>/, /categories/, /tag/<t>/, /tags/, /rss.xml, /sitemap.xml,
// /robots.txt and /404.html. No framework: one pass, a few seconds.

import fs from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import matter from 'gray-matter';
import { Marked } from 'marked';
import { markedHighlight } from 'marked-highlight';
import hljs from 'highlight.js';
import site from '../config.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'public');
const contentDir = path.join(root, 'content');

// ---------- helpers ----------

const esc = (s = '') => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Same result as lodash.kebabCase, which the old site used for /tag/ and /category/ URLs.
const kebab = (s) => String(s)
  .replace(/([a-z\d])([A-Z])/g, '$1 $2')
  .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
  .split(/[^A-Za-z\d]+/).filter(Boolean).join('-').toLowerCase();

const pad = (n) => String(n).padStart(2, '0');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const longDate = (d) => `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
const isoDay = (d) => d.toISOString().slice(0, 10);
const absUrl = (p) => site.url + (p.startsWith('/') ? p : `/${p}`);
const formatBytes = (b) => (b >= 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.round(b / 1e3)} KB`);

// Cut text to a search-snippet length at a word boundary.
const clip = (text = '', n = 158) => {
  const t = String(text).replace(/\s+/g, ' ').trim();
  if (t.length <= n) return t;
  const cut = t.slice(0, n - 1);
  return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[,;:.\s]+$/, '')}…`;
};

// Pixel size of a PNG or JPEG under static/, so <img> can carry width/height (no layout shift).
const sizeCache = new Map();
function imageSize(urlPath) {
  if (!urlPath || !urlPath.startsWith('/')) return null;
  if (sizeCache.has(urlPath)) return sizeCache.get(urlPath);
  let size = null;
  try {
    const b = readFileSync(path.join(root, 'static', decodeURIComponent(urlPath.split('?')[0])));
    if (b[0] === 0x89 && b.toString('ascii', 1, 4) === 'PNG') {
      size = { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
    } else if (b[0] === 0xff && b[1] === 0xd8) {
      let i = 2;
      while (i < b.length - 9) {
        if (b[i] !== 0xff) { i++; continue; }
        const m = b[i + 1];
        if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
          size = { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
          break;
        }
        i += 2 + b.readUInt16BE(i + 2);
      }
    }
  } catch { /* missing file: no size */ }
  sizeCache.set(urlPath, size);
  return size;
}
const sizeAttrs = (src) => {
  const z = imageSize(src);
  return z ? ` width="${z.w}" height="${z.h}"` : '';
};

async function write(rel, body) {
  const file = path.join(out, rel);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, body);
}

// ---------- markdown ----------

const makeMarked = () => new Marked(
  markedHighlight({
    emptyLangClass: 'hljs',
    langPrefix: 'hljs language-',
    highlight(code, lang) {
      const language = hljs.getLanguage(lang) ? lang : 'plaintext';
      return hljs.highlight(code, { language }).value;
    }
  }),
  { gfm: true }
);

function renderMarkdown(src) {
  const used = new Map(); // heading ids already given out in this document
  let images = 0; // the first image is usually the hero: load it eagerly
  const marked = makeMarked();
  marked.use({
    renderer: {
      heading({ tokens, depth }) {
        const text = this.parser.parseInline(tokens);
        const base = kebab(text.replace(/<[^>]+>/g, '')) || 'section';
        const n = used.get(base) || 0;
        used.set(base, n + 1);
        const id = n ? `${base}-${n}` : base;
        return `<h${depth} id="${id}"><a class="anchor" href="#${id}" aria-hidden="true" tabindex="-1">#</a>${text}</h${depth}>\n`;
      },
      link({ href, title, tokens }) {
        const text = this.parser.parseInline(tokens);
        const external = /^https?:\/\//.test(href) && !href.startsWith(site.url);
        const t = title ? ` title="${esc(title)}"` : '';
        const ext = external ? ' target="_blank" rel="noopener noreferrer"' : '';
        return `<a href="${esc(href)}"${t}${ext}>${text}</a>`;
      },
      image({ href, title, text }) {
        const src = href.startsWith('http') || href.startsWith('/') ? href : `/${href}`;
        const t = title ? ` title="${esc(title)}"` : '';
        const first = images++ === 0;
        const load = first ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"';
        return `<img src="${esc(src)}" alt="${esc(text)}"${t}${sizeAttrs(src)} ${load} decoding="async">`;
      },
      code({ text, lang }) {
        // marked-highlight has already turned text into highlighted HTML.
        const label = lang ? `<span class="code-lang">${esc(lang)}</span>` : '';
        return `<div class="code-block">${label}<button class="copy-btn code-copy" type="button" data-copy-code>Copy</button><pre><code class="hljs${lang ? ` language-${esc(lang)}` : ''}">${text}</code></pre></div>\n`;
      }
    }
  });
  return marked.parse(src);
}

// ---------- content ----------

async function loadMarkdown(dir) {
  const files = (await fs.readdir(path.join(contentDir, dir))).filter((f) => f.endsWith('.md')).sort();
  const docs = [];
  for (const f of files) {
    const raw = await fs.readFile(path.join(contentDir, dir, f), 'utf8');
    const { data, content } = matter(raw);
    if (data.draft === true) continue;
    const name = f.replace(/\.md$/, '');
    const url = data.slug ? `/${dir}/${data.slug}` : `/${dir}/${name}/`;
    const words = content.replace(/```[\s\S]*?```/g, ' ').split(/\s+/).filter(Boolean).length;
    docs.push({
      ...data,
      file: f,
      url,
      date: data.date ? new Date(data.date) : null,
      html: renderMarkdown(content),
      markdown: content.trim(),
      minutes: Math.max(1, Math.round(words / 230)),
      words,
      tags: data.tags || [],
      categorySlug: data.category ? kebab(data.category) : null
    });
  }
  return docs;
}

async function loadTools() {
  const data = JSON.parse(await fs.readFile(path.join(contentDir, 'tools.json'), 'utf8'));
  let live = false;
  try {
    const res = await fetch(data.manifest, { signal: AbortSignal.timeout(5000) });
    if (res.ok) {
      const manifest = await res.json();
      for (const t of data.tools) {
        const m = manifest.tools?.find((x) => x.id === t.id);
        if (m) Object.assign(t, { version: m.version, released: m.released, bytes: m.bytes });
      }
      for (const m of manifest.tools || []) {
        if (!data.tools.some((t) => t.id === m.id)) {
          data.tools.push({ id: m.id, name: m.name, platform: m.platform, version: m.version, released: m.released, bytes: m.bytes, summary: '', tags: [] });
        }
      }
      live = true;
    }
  } catch { /* offline: use the versions stored in content/tools.json */ }
  for (const t of data.tools) t.page = `${data.site}/${t.id}`;
  console.log(`tools: ${data.tools.length} (${live ? 'versions from releases.json' : 'offline, stored versions'})`);
  return data;
}

// Latest issues of the Substack newsletter, read from its RSS feed. Empty if offline.
async function loadNewsletter() {
  const n = site.newsletter;
  const cdata = (x = '') => x.replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, '$1').trim();
  const decode = (x) => x.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  try {
    const res = await fetch(n.feed, { signal: AbortSignal.timeout(6000), headers: { 'User-Agent': 'rpy3.com site build' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const xml = await res.text();
    const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, it]) => {
      const tag = (t) => decode(cdata((it.match(new RegExp(`<${t}>([\\s\\S]*?)</${t}>`)) || [])[1]));
      const title = tag('title');
      const issue = (title.match(/#(\d+)/) || [])[1];
      return {
        title: title.replace(new RegExp(`^${n.name}\\s*#\\d+\\s*:\\s*`, 'i'), ''),
        fullTitle: title,
        issue: issue ? Number(issue) : null,
        url: tag('link'),
        date: new Date(tag('pubDate')),
        description: tag('description')
      };
    }).filter((x) => x.url && !Number.isNaN(x.date.getTime()));
    console.log(`newsletter: ${items.length} issues from ${n.feed}`);
    return items;
  } catch (err) {
    console.log(`newsletter: feed unavailable (${err.message}), showing subscribe link only`);
    return [];
  }
}

// ---------- layout ----------

// Short content hashes so browsers and Cloudflare pick up new CSS/JS straight away.
const asset = {};
async function hashAssets() {
  for (const f of ['style.css', 'app.js', 'theme.js']) {
    const h = createHash('sha256').update(await fs.readFile(path.join(root, 'static', f))).digest('hex').slice(0, 10);
    asset[f] = `/${f}?v=${h}`;
  }
}

const PERSON_ID = `${site.url}/#person`;
const WEBSITE_ID = `${site.url}/#website`;

function graph(nodes, crumbs) {
  const c = site.author.contacts;
  const a = site.author;
  const person = {
    '@type': 'Person',
    '@id': PERSON_ID,
    name: a.name,
    alternateName: 'Bkrm',
    url: `${site.url}/`,
    image: absUrl(a.photo),
    description: a.summary || a.bio,
    ...(a.jobTitle ? { jobTitle: a.jobTitle } : {}),
    ...(a.company ? { worksFor: { '@type': 'Organization', name: a.company.name, url: a.company.url } } : {}),
    ...(a.location ? { homeLocation: { '@type': 'Place', name: a.location } } : {}),
    ...(a.knowsAbout ? { knowsAbout: a.knowsAbout } : {}),
    sameAs: [
      `https://github.com/${c.github}`,
      `https://www.linkedin.com/in/${c.linkedin}`,
      `https://x.com/${c.twitter}`,
      site.newsletter.url
    ]
  };
  const website = {
    '@type': 'WebSite',
    '@id': WEBSITE_ID,
    url: `${site.url}/`,
    name: 'rpy3',
    alternateName: site.title,
    description: site.description,
    inLanguage: 'en',
    publisher: { '@id': PERSON_ID },
    author: { '@id': PERSON_ID }
  };
  const all = [website, person, ...nodes];
  if (crumbs && crumbs.length) {
    all.push({
      '@type': 'BreadcrumbList',
      itemListElement: crumbs.map(([name, url], i) => ({ '@type': 'ListItem', position: i + 1, name, item: absUrl(url) }))
    });
  }
  return `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': all }).replace(/</g, '\\u003c')}</script>`;
}

// Every page goes through here. `title` is the page's own name; the <title> gets
// " · Bikram Dahal" when that still fits a search result. `headTitle` overrides it.
function layout({
  title, headTitle, description, url, body, image, imageAlt, type = 'website',
  extraHead = '', robots = null, ld = [], crumbs = null
}) {
  const suffix = ' · Bikram Dahal';
  const fullTitle = headTitle || (title.length + suffix.length <= 62 ? `${title}${suffix}` : title);
  const desc = clip(description || site.description);
  const ogDesc = clip(description || site.description, 200);
  const img = image || site.socialImage;
  const imgSize = imageSize(img);
  const big = imgSize && imgSize.w >= 600;
  const nav = site.menu.map((m) => `<a class="nav-link" href="${m.path}">${esc(m.label)}</a>`).join('');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="author" content="${esc(site.author.name)}">
${robots ? `<meta name="robots" content="${robots}">` : '<meta name="robots" content="index, follow, max-image-preview:large">'}
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/photo.png">
<link rel="preload" href="/fonts/archivo-latin-wdth-normal.woff2" as="font" type="font/woff2" crossorigin>
<script src="${asset['theme.js']}"></script>
<link rel="stylesheet" href="${asset['style.css']}">
<script src="${asset['app.js']}" defer></script>
<link rel="alternate" type="application/rss+xml" title="rpy3 writing" href="/rss.xml">
${url ? `<link rel="canonical" href="${absUrl(url)}">` : ''}
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="rpy3 · ${esc(site.author.name)}">
<meta property="og:locale" content="en_US">
${url ? `<meta property="og:url" content="${absUrl(url)}">` : ''}
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(ogDesc)}">
<meta property="og:image" content="${esc(absUrl(img))}">
${imgSize ? `<meta property="og:image:width" content="${imgSize.w}">\n<meta property="og:image:height" content="${imgSize.h}">` : ''}
<meta property="og:image:alt" content="${esc(imageAlt || title)}">
<meta name="twitter:card" content="${big ? 'summary_large_image' : 'summary'}">
<meta name="twitter:site" content="@${site.author.contacts.twitter}">
<meta name="twitter:creator" content="@${site.author.contacts.twitter}">
${extraHead}
${robots && robots.startsWith('noindex') && !url ? '' : graph(ld, crumbs)}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="top">
  <div class="wrap">
    <div class="top-row">
      <a class="wordmark" href="/">${site.wordmark}<span class="slash">/</span><span class="wordmark-sub">bkrm</span></a>
      <nav class="top-controls" aria-label="Main">
        ${nav}
        <a class="subscribe-btn" href="${site.newsletter.subscribe}">Subscribe</a>
        <button class="theme-btn" type="button" data-theme-toggle aria-label="Switch colour theme" title="Switch light or dark theme">
          <span class="theme-dot" aria-hidden="true"></span>
          <span data-theme-label>Theme</span>
        </button>
      </nav>
    </div>
  </div>
</header>
<main class="wrap" id="main">
${body}
</main>
<footer>
  <div class="wrap">
    <p>© ${site.since}–${Math.max(site.copyrightTo || 0, new Date().getUTCFullYear())} ${esc(site.author.name)}</p>
    <p class="footer-links">
      <a href="/pages/about/">About</a>
      <a href="/rss.xml">RSS</a>
      <a href="/llms.txt">llms.txt</a>
      <a href="https://github.com/${site.author.contacts.github}" rel="me">GitHub</a>
      <a href="https://www.linkedin.com/in/${site.author.contacts.linkedin}" rel="me">LinkedIn</a>
      <a href="https://x.com/${site.author.contacts.twitter}" rel="me">X</a>
      <a href="https://tools.rpy3.com">tools.rpy3.com</a>
    </p>
  </div>
</footer>
</body>
</html>
`;
}

// ---------- blocks ----------

function sectionHead(id, title, count, link) {
  return `<div class="section-head" id="${id}">
    <h2>${esc(title)}${count != null ? ` <span class="section-count">${pad(count)}</span>` : ''}</h2>
    ${link ? `<a class="section-link" href="${link.href}">${esc(link.label)} <span aria-hidden="true">→</span></a>` : ''}
  </div>`;
}

function toolRows(tools) {
  const rows = tools.map((t, i) => {
    const icon = t.icon
      ? `<img class="icon" src="/icons/${esc(t.icon)}" width="56" height="56" alt="">`
      : `<span class="icon monogram" aria-hidden="true">${esc(t.name.slice(0, 2))}</span>`;
    const tags = (t.tags || []).length
      ? `<ul class="row-tags" aria-label="Capabilities">${t.tags.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
    return `<li class="row tool-row">
      <span class="number">${pad(i + 1)}</span>
      ${icon}
      <h3><a href="${t.page}">${esc(t.name)}</a></h3>
      <div class="what-col">
        <p class="what">${esc(t.summary)}</p>
        ${tags}
      </div>
      <p class="meta"><span>${esc(t.platform || '')}</span><span>${esc(t.version || '')}</span><span>${t.bytes ? formatBytes(t.bytes) : ''}</span></p>
      <span class="get" aria-hidden="true">↗</span>
    </li>`;
  }).join('\n');
  return `<p class="index-head tool-head-row" aria-hidden="true"><span>No.</span><span></span><span>Tool</span><span>What it does</span><span>For</span><span>Version</span><span>Size</span><span>Open</span></p>
  <ol class="rows">${rows}</ol>`;
}

function postRows(posts, { numbered = true } = {}) {
  const total = posts.length;
  const rows = posts.map((p, i) => {
    const search = [p.title, p.description, p.category, ...p.tags].join(' ');
    return `<li class="row post-row" data-search="${esc(search)}" data-tags="${esc(p.categorySlug || '')}">
      <span class="number">${numbered ? pad(total - i) : ''}</span>
      <time class="post-date" datetime="${isoDay(p.date)}">${longDate(p.date)}</time>
      <div class="what-col">
        <h3><a href="${p.url}">${esc(p.title)}</a></h3>
        <p class="what">${esc(p.description || '')}</p>
      </div>
      <p class="meta"><span>${esc(p.category || '')}</span><span>${p.minutes} min</span></p>
      <span class="get" aria-hidden="true">→</span>
    </li>`;
  }).join('\n');
  return `<p class="index-head post-head-row" aria-hidden="true"><span>No.</span><span>Date</span><span>Title</span><span>Topic</span><span>Read</span><span></span></p>
  <ol class="rows">${rows}</ol>`;
}

function newsletterRows(items) {
  const rows = items.map((n) => `<li class="row post-row">
      <span class="number">${n.issue ? `#${n.issue}` : ''}</span>
      <time class="post-date" datetime="${isoDay(n.date)}">${longDate(n.date)}</time>
      <div class="what-col">
        <h3><a href="${esc(n.url)}">${esc(n.title)}</a></h3>
        ${n.description ? `<p class="what">${esc(n.description)}</p>` : ''}
      </div>
      <p class="meta"><span>Substack</span><span></span></p>
      <span class="get" aria-hidden="true">↗</span>
    </li>`).join('\n');
  return `<p class="index-head post-head-row" aria-hidden="true"><span>No.</span><span>Date</span><span>Issue</span><span>On</span><span></span><span></span></p>
  <ol class="rows">${rows}</ol>`;
}

function newsletterSection(items) {
  const n = site.newsletter;
  const latest = items.slice(0, n.show);
  return `<section class="index" aria-labelledby="notes-title">
  ${sectionHead('notes', n.name, items.length || null, { href: n.url, label: 'All issues on Substack' }).replace('<h2>', '<h2 id="notes-title">')}
  <p class="section-blurb">${esc(n.blurb)}</p>
  ${latest.length ? newsletterRows(latest) : ''}
  <div class="subscribe-row">
    <a class="download" href="${n.subscribe}">
      <span class="verb">Subscribe</span>
      <span class="arrow" aria-hidden="true">↗</span>
      <span class="file">Free, by email on Substack</span>
    </a>
    <p class="small">Prefer a feed reader? <a href="${n.feed}">RSS: ${esc(n.feed.replace('https://', ''))}</a></p>
  </div>
</section>`;
}

// Products, each with its recorded walkthroughs (which play on the product's own site) and either
// its own signup link or a mailto for anyone who wants to use it.
const mmss = (sec) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`;

function productsSection(data) {
  const email = site.author.contacts.email;
  const items = data.products.map((p, i) => {
    const mail = `mailto:${email}?subject=${encodeURIComponent(`I'd like to use ${p.name}`)}`;
    const host = p.site.replace(/^https?:\/\/(www\.)?/, '');
    const videos = p.videos.map((v) => `<li class="walk">
        <a class="walk-link" href="${esc(v.url)}">
          <span class="walk-shot">
            <img src="${esc(v.poster)}"${sizeAttrs(v.poster)} alt="${esc(`${p.name} walkthrough: ${v.title}`)}" loading="lazy" decoding="async">
            <span class="walk-play" aria-hidden="true">▶${v.seconds ? ` ${mmss(v.seconds)}` : ''}</span>
          </span>
          <span class="walk-title">${esc(v.title)}</span>
        </a>
        <p class="walk-meta">${esc(v.tag || '')}</p>
      </li>`).join('\n');
    return `<article class="product" id="${esc(p.id)}">
    <div class="product-info">
      <p class="kind"><span class="number">${pad(i + 1)}</span> ${esc(p.kind)}</p>
      <h3>${esc(p.name)}</h3>
      <p class="what">${esc(p.summary)}</p>
      ${p.signup
        ? `<a class="mail-btn" href="${esc(p.signup.url)}">${esc(p.signup.label)} <span aria-hidden="true">↗</span></a>`
        : `<a class="mail-btn" href="${mail}">Want to use it? Email me <span aria-hidden="true">→</span></a>`}
      <p class="product-links"><a href="${esc(p.site)}">${esc(host)} ↗</a><a href="${esc(p.walkthroughs)}">All walkthroughs ↗</a></p>
    </div>
    <ul class="walks${p.videos.length === 1 ? ' walks-one' : ''}" aria-label="${esc(p.name)} walkthroughs">
      ${videos}
    </ul>
  </article>`;
  }).join('\n');
  return `<section class="index" aria-labelledby="products-title">
  ${sectionHead('products', 'Products', data.products.length, { href: `mailto:${email}?subject=${encodeURIComponent('Products on rpy3.com')}`, label: 'Email me' }).replace('<h2>', '<h2 id="products-title">')}
  <p class="section-blurb">${esc(data.intro)}</p>
  <div class="products">
  ${items}
  </div>
</section>`;
}

function authorCard() {
  const c = site.author.contacts;
  return `<aside class="author-card">
    <img src="${site.author.photo}" width="72" height="72" alt="${esc(site.author.name)}">
    <div>
      <p class="kind">Written by</p>
      <p class="author-name">${esc(site.author.name)}</p>
      <p class="author-bio">${esc(site.author.bio)}</p>
      <p class="author-links">
        <a href="https://github.com/${c.github}">GitHub</a>
        <a href="https://www.linkedin.com/in/${c.linkedin}">LinkedIn</a>
        <a href="https://x.com/${c.twitter}">X</a>
        <a href="mailto:${c.email}">Email</a>
        <a href="${site.newsletter.subscribe}">${esc(site.newsletter.name)}</a>
      </p>
    </div>
  </aside>`;
}

function contactList() {
  const c = site.author.contacts;
  const items = [
    ['Email', `mailto:${c.email}`, c.email],
    ['GitHub', `https://github.com/${c.github}`, `github.com/${c.github}`],
    ['LinkedIn', `https://www.linkedin.com/in/${c.linkedin}`, `linkedin.com/in/${c.linkedin}`],
    ['X / Twitter', `https://x.com/${c.twitter}`, `@${c.twitter}`],
    ['Newsletter', site.newsletter.subscribe, `${site.newsletter.name} on Substack`],
    ['RSS', '/rss.xml', 'rpy3.com/rss.xml']
  ];
  return `<dl class="specs contact-list">${items.map(([k, href, label]) => `<div><dt>${k}</dt><dd><a href="${href}">${esc(label)}</a></dd></div>`).join('')}</dl>`;
}

// ---------- pages ----------

function homePage(posts, tools, categories, notes, products) {
  const c = site.author.contacts;
  const pills = categories.map(([slug, { name }]) => `<button type="button" class="pill" data-filter-pill="${slug}" aria-pressed="false">${esc(name)}</button>`).join('');
  const body = `
<section class="intro">
  <div class="intro-main">
    <p class="eyebrow"><img class="intro-photo" src="${site.author.photo}" width="40" height="40" alt="">${esc(site.author.name)} · Bkrm</p>
    <h1>${esc(site.headline)}</h1>
    <p class="intro-lead">Notes on data, deployment and AI tooling, and the small Mac apps I build when nothing else fits.</p>
  </div>
  <dl class="facts">
    <div><dt>Products</dt><dd>${products.products.map((p) => `<a href="#${esc(p.id)}">${esc(p.name)}</a>`).join(' · ')}</dd></div>
    <div><dt>Newsletter</dt><dd><a href="#notes">${esc(site.newsletter.name)}</a>${notes.length ? `, ${notes.length} issues` : ''} · <a href="${site.newsletter.subscribe}">Subscribe</a></dd></div>
    <div><dt>Tools</dt><dd><a href="/tools/">${pad(tools.tools.length)} Mac apps</a> on <a href="https://tools.rpy3.com">tools.rpy3.com</a></dd></div>
    <div><dt>Latest</dt><dd><a href="${posts[0].url}">${esc(posts[0].title)}</a></dd></div>
    <div><dt>Elsewhere</dt><dd><a href="https://github.com/${c.github}">GitHub</a> · <a href="https://www.linkedin.com/in/${c.linkedin}">LinkedIn</a> · <a href="https://x.com/${c.twitter}">X</a> · <a href="mailto:${c.email}">Email</a></dd></div>
  </dl>
</section>

${productsSection(products)}

${newsletterSection(notes)}

<section class="index" aria-labelledby="writing-title">
  ${sectionHead('writing', 'Writing', posts.length, { href: '/categories/', label: 'Topics' }).replace('<h2>', '<h2 id="writing-title">')}
  <div class="filter-bar">
    <label class="search-field">
      <span class="sr-only">Filter posts</span>
      <input type="search" placeholder="Filter posts…" autocomplete="off" spellcheck="false" data-filter-input>
      <kbd class="slash-hint" aria-hidden="true">/</kbd>
    </label>
    <div class="filter-pills" role="group" aria-label="Filter by topic">
      <button type="button" class="pill" data-filter-pill="all" aria-pressed="true">All</button>
      ${pills}
    </div>
    <div class="filter-meta">
      <span class="filter-count" data-filter-count>${pad(posts.length)} / ${pad(posts.length)}</span>
      <button type="button" class="clear-btn" data-filter-clear hidden>Clear</button>
    </div>
  </div>
  ${postRows(posts)}
  <p class="filter-empty" data-filter-empty hidden>No posts match that filter.</p>
</section>

<section class="index" aria-labelledby="tools-title">
  ${sectionHead('tools', 'Tools', tools.tools.length, { href: 'https://tools.rpy3.com', label: 'Downloads on tools.rpy3.com' }).replace('<h2>', '<h2 id="tools-title">')}
  ${toolRows(tools.tools)}
</section>

<p class="more-link"><a href="https://github.com/${c.github}">Open source on GitHub <span aria-hidden="true">↗</span></a></p>`;
  const ld = [
    {
      '@type': 'ProfilePage',
      '@id': `${site.url}/#webpage`,
      url: `${site.url}/`,
      name: site.homeTitle,
      description: site.description,
      isPartOf: { '@id': WEBSITE_ID },
      about: { '@id': PERSON_ID },
      mainEntity: { '@id': PERSON_ID },
      inLanguage: 'en'
    },
    {
      '@type': 'ItemList',
      name: 'Products',
      itemListElement: products.products.map((p, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        item: {
          '@type': 'SoftwareApplication',
          name: p.name,
          url: p.site,
          description: p.summary,
          applicationCategory: 'BusinessApplication',
          operatingSystem: 'Web'
        }
      }))
    },
    {
      '@type': 'ItemList',
      name: 'Writing',
      itemListElement: posts.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: absUrl(p.url), name: p.title }))
    }
  ];
  return layout({
    title: site.author.name,
    headTitle: site.homeTitle,
    description: site.description,
    url: '/',
    type: 'profile',
    body,
    ld
  });
}

function toolsPage(tools) {
  const updated = tools.tools.map((t) => t.released).filter(Boolean).sort().pop();
  const body = `
<section class="intro">
  <div class="intro-main">
    <p class="eyebrow">rpy3/tools</p>
    <h1>Small tools we built because we needed them.</h1>
    <p class="intro-lead">Signed and notarized Mac apps. Each one has screenshots, install steps and release notes on its own page at tools.rpy3.com.</p>
  </div>
  <dl class="facts">
    <div><dt>Index</dt><dd>${pad(tools.tools.length)} tools</dd></div>
    ${updated ? `<div><dt>Updated</dt><dd>${longDate(new Date(updated))}</dd></div>` : ''}
    <div><dt>Platform</dt><dd>macOS, Apple silicon and Intel</dd></div>
    <div><dt>Access</dt><dd>Downloads need one password, asked once per browser</dd></div>
  </dl>
</section>
<section class="index" aria-label="All tools">
  ${toolRows(tools.tools)}
</section>
<a class="download big-link" href="https://tools.rpy3.com">
  <span class="verb">Open tools.rpy3.com</span>
  <span class="arrow" aria-hidden="true">↗</span>
  <span class="file">Downloads, SHA-256 checksums and release notes</span>
</a>`;
  const names = tools.tools.map((t) => t.name);
  const nameList = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
  return layout({
    title: 'Tools',
    headTitle: `Mac tools: ${nameList} · Bikram Dahal`,
    description: `Small, signed and notarized Mac apps by Bikram Dahal: ${tools.tools.map((t) => `${t.name} (${t.headline || t.summary})`).join('; ')}.`,
    url: '/tools/',
    body,
    crumbs: [['Home', '/'], ['Tools', '/tools/']],
    ld: [
      {
        '@type': 'CollectionPage',
        url: absUrl('/tools/'),
        name: `Mac tools: ${nameList}`,
        isPartOf: { '@id': WEBSITE_ID },
        author: { '@id': PERSON_ID }
      },
      {
        '@type': 'ItemList',
        itemListElement: tools.tools.map((t, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          item: {
            '@type': 'SoftwareApplication',
            name: t.name,
            url: t.page,
            description: t.summary,
            operatingSystem: 'macOS',
            applicationCategory: 'UtilitiesApplication',
            ...(t.version ? { softwareVersion: t.version } : {}),
            ...(t.icon ? { image: absUrl(`/icons/${t.icon}`) } : {}),
            author: { '@id': PERSON_ID }
          }
        }))
      }
    ]
  });
}

function postPage(post, prev, next) {
  const tags = post.tags.length
    ? `<ul class="badges">${post.tags.map((t) => `<li><a href="/tag/${kebab(t)}/">${esc(t)}</a></li>`).join('')}</ul>` : '';
  const pager = (prev || next) ? `<nav class="tool-pager" aria-label="More writing">
    ${prev ? `<a class="pager-link prev" href="${prev.url}"><span class="pager-dir">← Newer</span><span class="pager-name">${esc(prev.title)}</span></a>` : '<span></span>'}
    ${next ? `<a class="pager-link next" href="${next.url}"><span class="pager-dir">Older →</span><span class="pager-name">${esc(next.title)}</span></a>` : '<span></span>'}
  </nav>` : '';
  const body = `
<p class="crumb"><a href="/#writing">← Writing</a><span>${longDate(post.date)}</span></p>
<article class="post">
  <header class="post-head">
    <div class="post-title">
      ${post.category ? `<p class="kind"><a href="/category/${post.categorySlug}/">${esc(post.category)}</a></p>` : ''}
      <h1>${esc(post.title)}</h1>
    </div>
    <div class="post-side">
      ${post.description ? `<p class="lead">${esc(post.description)}</p>` : ''}
      <dl class="facts">
        <div><dt>Published</dt><dd><time datetime="${isoDay(post.date)}">${longDate(post.date)}</time></dd></div>
        <div><dt>Reading</dt><dd>${post.minutes} min</dd></div>
      </dl>
      ${tags}
    </div>
  </header>
  <div class="prose">
${post.html}
  </div>
</article>
${authorCard()}
${pager}`;
  const modified = post.updated ? new Date(post.updated) : post.date;
  const ld = [{
    '@type': 'BlogPosting',
    '@id': `${absUrl(post.url)}#article`,
    headline: post.title,
    description: post.description,
    datePublished: post.date.toISOString(),
    dateModified: modified.toISOString(),
    author: { '@id': PERSON_ID },
    publisher: { '@id': PERSON_ID },
    mainEntityOfPage: absUrl(post.url),
    isPartOf: { '@id': WEBSITE_ID },
    url: absUrl(post.url),
    ...(post.socialImage ? { image: absUrl(post.socialImage) } : {}),
    ...(post.category ? { articleSection: post.category } : {}),
    ...(post.tags.length ? { keywords: post.tags.join(', ') } : {}),
    wordCount: post.words,
    inLanguage: 'en'
  }];
  const articleMeta = [
    `<meta property="article:published_time" content="${post.date.toISOString()}">`,
    `<meta property="article:modified_time" content="${modified.toISOString()}">`,
    `<meta property="article:author" content="${site.url}/pages/about/">`,
    post.category ? `<meta property="article:section" content="${esc(post.category)}">` : '',
    ...post.tags.map((t) => `<meta property="article:tag" content="${esc(t)}">`)
  ].filter(Boolean).join('\n');
  return layout({
    title: post.title,
    description: post.description,
    url: post.url,
    image: post.socialImage ? (post.socialImage.startsWith('/') ? post.socialImage : `/${post.socialImage}`) : null,
    imageAlt: post.title,
    type: 'article',
    body,
    extraHead: articleMeta,
    ld,
    crumbs: [['Home', '/'], ...(post.category ? [[post.category, `/category/${post.categorySlug}/`]] : []), [post.title, post.url]]
  });
}

function mdPage(page) {
  const extra = page.file === 'contacts.md' ? contactList() : page.file === 'about.md' ? authorCard() : '';
  const body = `
<p class="crumb"><a href="/">← Home</a><span></span></p>
<article class="post page">
  <header class="post-head single">
    <div class="post-title"><h1>${esc(page.title)}</h1></div>
  </header>
  ${page.html.trim() ? `<div class="prose">\n${page.html}\n  </div>` : ''}
  ${extra}
</article>`;
  const meta = (site.pageMeta || {})[page.file] || {};
  return layout({
    title: page.title,
    headTitle: meta.title,
    description: page.description || meta.description,
    url: page.url,
    image: page.socialImage,
    body,
    crumbs: [['Home', '/'], [meta.title || page.title, page.url]],
    ld: [{
      '@type': meta.type || 'WebPage',
      url: absUrl(page.url),
      name: meta.title || page.title,
      isPartOf: { '@id': WEBSITE_ID },
      about: { '@id': PERSON_ID },
      ...(meta.type === 'AboutPage' || meta.type === 'ContactPage' ? { mainEntity: { '@id': PERSON_ID } } : {})
    }]
  });
}

function listPage({ kind, title, url, posts, back = { href: '/#writing', label: '← Writing' }, robots = null, parent }) {
  const body = `
<p class="crumb"><a href="${back.href}">${back.label}</a><span>${pad(posts.length)} post${posts.length === 1 ? '' : 's'}</span></p>
<section class="index list-page">
  <header class="post-head single">
    <div class="post-title"><p class="kind">${esc(kind)}</p><h1>${esc(title)}</h1></div>
  </header>
  ${postRows(posts, { numbered: false })}
</section>`;
  const n = posts.length;
  const heading = kind === 'Tag' ? `Posts tagged “${title}”` : `Posts on ${title}`;
  return layout({
    title: heading,
    description: `${n} post${n === 1 ? '' : 's'} by ${site.author.name} on ${title}: ${posts.map((p) => p.title).join('; ')}.${n === 1 && posts[0].description ? ` ${posts[0].description}` : ''}`,
    url,
    body,
    robots,
    crumbs: [['Home', '/'], parent, [title, url]],
    ld: [{
      '@type': 'CollectionPage',
      url: absUrl(url),
      name: heading,
      isPartOf: { '@id': WEBSITE_ID },
      mainEntity: {
        '@type': 'ItemList',
        itemListElement: posts.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: absUrl(p.url), name: p.title }))
      }
    }]
  });
}

function termsPage({ kind, url, items, prefix, robots = null }) {
  const rows = items.map(([slug, { name, posts }]) => `<li class="row term-row">
      <h3><a href="/${prefix}/${slug}/">${esc(name)}</a></h3>
      <p class="meta"><span>${pad(posts.length)} post${posts.length === 1 ? '' : 's'}</span></p>
      <span class="get" aria-hidden="true">→</span>
    </li>`).join('\n');
  const body = `
<p class="crumb"><a href="/#writing">← Writing</a><span>${pad(items.length)}</span></p>
<section class="index list-page">
  <header class="post-head single"><div class="post-title"><h1>${esc(kind)}</h1></div></header>
  <ol class="rows">${rows}</ol>
</section>`;
  const heading = kind === 'Topics' ? 'Writing topics' : 'All tags';
  return layout({
    title: heading,
    description: `${heading} on rpy3, the blog of ${site.author.name}: ${items.map(([, t]) => `${t.name} (${t.posts.length})`).join(', ')}.`,
    url,
    body,
    robots,
    crumbs: [['Home', '/'], [heading, url]],
    ld: [{ '@type': 'CollectionPage', url: absUrl(url), name: heading, isPartOf: { '@id': WEBSITE_ID } }]
  });
}

function notFoundPage() {
  const body = `
<section class="gate">
  <p class="eyebrow">404</p>
  <h1>Nothing lives at this address.</h1>
  <p>The page may have moved when the site was rebuilt. Try the <a href="/#writing">writing index</a> or the <a href="/tools/">tools</a>.</p>
</section>`;
  return layout({ title: 'Page not found', body, robots: 'noindex' });
}

// Tag pages stay reachable and followed, but out of the index.
const TAG_ROBOTS = 'noindex, follow';

// ---------- feeds ----------

function rss(posts) {
  const items = posts.map((p) => `    <item>
      <title>${esc(p.title)}</title>
      <link>${absUrl(p.url)}</link>
      <guid>${absUrl(p.url)}</guid>
      <pubDate>${p.date.toUTCString()}</pubDate>
      ${p.category ? `<category>${esc(p.category)}</category>` : ''}
      <description>${esc(p.description || '')}</description>
      <content:encoded><![CDATA[${p.html.replace(/]]>/g, ']]]]><![CDATA[>')}]]></content:encoded>
    </item>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${esc(site.title)}</title>
    <link>${site.url}</link>
    <description>${esc(site.description)}</description>
    <atom:link href="${site.url}/rss.xml" rel="self" type="application/rss+xml"/>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${items}
  </channel>
</rss>
`;
}

function sitemap(urls) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(([u, d]) => `  <url><loc>${absUrl(u)}</loc>${d ? `<lastmod>${d}</lastmod>` : ''}</url>`).join('\n')}
</urlset>
`;
}

// ---------- llms.txt ----------
// /llms.txt (llmstxt.org): a plain-markdown map of the site for LLMs and AI search.
// /llms-full.txt: the same, followed by the full text of the About page and every post.

function llmsTxt({ posts, pages, tools, notes, products, full }) {
  const a = site.author;
  const c = a.contacts;
  const abs = (md) => md.replace(/\]\(\//g, `](${site.url}/`);
  const about = pages.find((p) => p.file === 'about.md');
  const L = [];
  L.push(`# ${site.title}`, '');
  L.push(`> rpy3.com is the personal site of ${a.name} (Bkrm). ${a.summary}`, '');
  L.push('## Facts');
  L.push(`- Name: ${a.name} (also Bkrm)`);
  if (a.jobTitle && a.company) L.push(`- Role: ${a.jobTitle}, ${a.company.name} (${a.company.url})`);
  if (a.location) L.push(`- Based in: ${a.location}`);
  if (a.background?.length) L.push(`- Before Docsumo: ${a.background.join('; ')}`);
  if (a.knowsAbout) L.push(`- Works on: ${a.knowsAbout.join(', ')}`);
  L.push(`- Email: ${c.email}`);
  L.push(`- GitHub: https://github.com/${c.github}`);
  L.push(`- LinkedIn: https://www.linkedin.com/in/${c.linkedin}`);
  L.push(`- X: https://x.com/${c.twitter}`);
  L.push(`- Newsletter: ${site.newsletter.name}, ${site.newsletter.url}`, '');

  L.push('## About');
  if (about) L.push(`- [About ${a.name}](${absUrl(about.url)}): background, products and writing`);
  L.push(`- [Contact](${site.url}/pages/contacts/): email, GitHub, LinkedIn, X and the newsletter`, '');

  L.push('## Products');
  for (const p of products.products) L.push(`- [${p.name}](${p.site}): ${p.kind}. ${p.summary}`);
  L.push(`- Overview with walkthrough videos: ${site.url}/#products`, '');

  L.push('## Mac tools');
  for (const t of tools.tools) L.push(`- [${t.name}](https://tools.rpy3.com/${t.id}): ${t.headline || t.summary}`);
  L.push(`- All tools: ${site.url}/tools/ and https://tools.rpy3.com`, '');

  L.push('## Writing');
  for (const p of posts) L.push(`- [${p.title}](${absUrl(p.url)}) (${isoDay(p.date)}): ${p.description || ''}`.trimEnd());
  L.push('');

  L.push(`## Newsletter: ${site.newsletter.name}`);
  L.push(`- [${site.newsletter.name}](${site.newsletter.url}): ${site.newsletter.blurb}`);
  for (const n of notes) L.push(`- [${n.fullTitle || n.title}](${n.url})`);
  L.push('');

  L.push('## Optional');
  if (!full) L.push(`- [Full text](${site.url}/llms-full.txt): this file plus the About page and every post in full`);
  L.push(`- [RSS](${site.url}/rss.xml)`);
  L.push(`- [Sitemap](${site.url}/sitemap.xml)`);

  if (full) {
    if (about) L.push('', '---', '', `# ${about.title}`, `URL: ${absUrl(about.url)}`, '', abs(about.markdown));
    for (const p of posts) {
      L.push('', '---', '', `# ${p.title}`, `URL: ${absUrl(p.url)}`, `Date: ${isoDay(p.date)}`);
      if (p.description) L.push(`Summary: ${p.description}`);
      L.push('', abs(p.markdown));
    }
  }
  return L.join('\n') + '\n';
}

// ---------- main ----------

async function main() {
  const started = Date.now();
  await fs.rm(out, { recursive: true, force: true });
  await fs.cp(path.join(root, 'static'), out, { recursive: true, filter: (src) => !src.endsWith('.DS_Store') });

  await hashAssets();
  const posts = (await loadMarkdown('posts')).filter((p) => p.template === 'post').sort((a, b) => b.date - a.date);
  const pages = (await loadMarkdown('pages')).filter((p) => p.template === 'page');
  const tools = await loadTools();
  const notes = await loadNewsletter();
  const products = JSON.parse(await fs.readFile(path.join(contentDir, 'products.json'), 'utf8'));

  const group = (key) => {
    const m = new Map();
    for (const p of posts) {
      const names = key === 'category' ? (p.category ? [p.category] : []) : p.tags;
      for (const name of names) {
        const slug = kebab(name);
        if (!m.has(slug)) m.set(slug, { name, posts: [] });
        m.get(slug).posts.push(p);
      }
    }
    return [...m.entries()].sort((a, b) => b[1].posts.length - a[1].posts.length || a[1].name.localeCompare(b[1].name));
  };
  const categories = group('category');
  const tags = group('tag');

  await write('index.html', homePage(posts, tools, categories, notes, products));
  await write('tools/index.html', toolsPage(tools));
  for (let i = 0; i < posts.length; i++) {
    // Served as /posts/<slug> (no trailing slash), the URL the old site used.
    await write(`${posts[i].url.slice(1)}.html`, postPage(posts[i], posts[i - 1], posts[i + 1]));
  }
  for (const p of pages) await write(`${p.url.slice(1)}index.html`, mdPage(p));
  for (const [slug, c] of categories) {
    await write(`category/${slug}/index.html`, listPage({ kind: 'Topic', title: c.name, url: `/category/${slug}/`, posts: c.posts, back: { href: '/categories/', label: '← Topics' }, parent: ['Writing topics', '/categories/'] }));
  }
  for (const [slug, t] of tags) {
    await write(`tag/${slug}/index.html`, listPage({ kind: 'Tag', title: t.name, url: `/tag/${slug}/`, posts: t.posts, back: { href: '/tags/', label: '← Tags' }, parent: ['All tags', '/tags/'], robots: TAG_ROBOTS }));
  }
  await write('categories/index.html', termsPage({ kind: 'Topics', url: '/categories/', items: categories, prefix: 'category' }));
  await write('tags/index.html', termsPage({ kind: 'Tags', url: '/tags/', items: tags, prefix: 'tag', robots: TAG_ROBOTS }));
  await write('404.html', notFoundPage());
  await write('rss.xml', rss(posts));

  const today = isoDay(new Date());
  await write('sitemap.xml', sitemap([
    ['/', today], ['/tools/', today],
    ...posts.map((p) => [p.url, isoDay(p.date)]),
    ...pages.map((p) => [p.url, null]),
    ['/categories/', null], ...categories.map(([s]) => [`/category/${s}/`, null])
    // Tag pages are noindex (mostly one post each, thin duplicates of the posts), so not listed.
  ]));
  await write('robots.txt', `User-agent: *\nAllow: /\n\n# Plain-markdown summary for LLMs: ${site.url}/llms.txt\nSitemap: ${site.url}/sitemap.xml\n`);
  const llmsData = { posts, pages, tools, notes, products };
  await write('llms.txt', llmsTxt({ ...llmsData, full: false }));
  await write('llms-full.txt', llmsTxt({ ...llmsData, full: true }));

  console.log(`built ${posts.length} posts, ${pages.length} pages, ${categories.length} topics, ${tags.length} tags in ${Date.now() - started} ms -> public/`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
