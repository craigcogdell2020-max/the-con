# THE CON — Independent Investigative Newsroom

A dark-mode, high-contrast 5-page multimedia news website designed to run **100% free on Netlify**, complete with **image, video, and audio story support**, **one-click social sharing**, a **built-in live local Studio editor (`/studio`)**, and a **free Netlify + GitHub CMS (`/admin`)**.

---

## The 5 Website Pages

1. **Home (`/`)** — Lead investigative hero, live breaking-news ticker, Newsroom Wire, latest stories grid, Watch & Listen multimedia spotlight, and confidential tip banner.
2. **Stories (`/stories/`)** — Full searchable, filterable archive by category and media type (Video, Audio, Video + Audio) with quick-share buttons on every story.
3. **Watch & Listen (`/watch-listen/`)** — Interactive cinema Video Theater with playlist switcher + custom dark-mode Audio/Podcast Players with scrubbing, skip buttons, speed control (`1x`–`2x`), and animated waveforms.
4. **About (`/about/`)** — Mission statement, editorial verification charter, key metrics, and newsroom team masthead.
5. **Contact / Tips (`/contact/`)** — Free **Netlify Forms** confidential tip & correspondence form (with spam honeypot), newsroom desk directory, copyable PGP fingerprint, and source FAQ.

Plus: every published story automatically generates its own SEO & Open Graph shareable page at `/story/<slug>/` and updates `/rss.xml`!

---

## 1. Run & Edit Locally (Live Studio)

Zero dependencies to install—runs natively on Node 18+:

```bash
npm run dev
```

Then open:
- **Live Site:** `http://localhost:4321/`
- **Live Newsroom Studio:** `http://localhost:4321/studio/` (or click the floating **✎ Edit This Page** button in the bottom-right corner of any page)

Inside `/studio/`, you can:
- Edit all **5 pages** (`Home`, `Stories`, `Watch & Listen`, `About`, `Contact / Tips`) and **Site Settings / Breaking Ticker**.
- **Create, edit, or delete stories** with a Markdown toolbar.
- **Upload Images, Videos (`.mp4`/`.webm`), and Audio (`.mp3`/`.wav`/`.m4a`)** straight from your computer—or paste YouTube/Vimeo links.
- Every Save writes directly to `content/` and `public/uploads/` and automatically rebuilds `dist/` in milliseconds!

---

## 2. Deploy FREE on Netlify + Enable `/admin` CMS

Netlify's Starter tier hosts static sites, forms, and automatic Git rebuilds for free.

### Step-by-Step Setup:
1. **Create a free GitHub repository** (e.g., `your-username/the-con`) and push this folder to the `main` branch.
2. **Update `public/admin/config.yml`**:
   - Change `repo: YOUR_GITHUB_USERNAME/the-con` to your real GitHub repository name.
   - Update `site_url` and `display_url` once Netlify assigns your live URL (and also update `siteUrl` in `content/site.json`).
3. **Connect to Netlify (Free Starter Plan)**:
   - Log into [Netlify](https://app.netlify.com) → **Add new site** → **Import an existing project** → pick your GitHub repo.
   - Netlify reads `netlify.toml` automatically (`Build command: npm run build`, `Publish directory: dist`).
   - Click **Deploy site**!
4. **Edit Your Live Site Anytime at `https://your-site.netlify.app/admin/`**:
   - Powered by **Sveltia CMS** (modern, free drop-in successor to Decap/Netlify CMS).
   - Sign in with your GitHub account (supports GitHub Personal Access Token login right out of the box—no paid auth add-on required!).
   - Edit any of the 5 pages, create new stories, upload images/audio/video, and click **Publish**.
   - Netlify automatically rebuilds and publishes your updated site in ~15–30 seconds!

> **Tip for large videos on Netlify's free plan:** Upload images and short audio/video clips directly in `/admin` or `/studio`. For longer HD documentaries (10+ minutes), upload to YouTube (Unlisted or Public) or Vimeo and paste the URL into the story's **Video Embed URL** field—our video theater embeds it seamlessly without eating your free Netlify bandwidth!
