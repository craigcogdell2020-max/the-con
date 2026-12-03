import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const CONTENT_DIR = path.join(ROOT, "content");
const PUBLIC_DIR = path.join(ROOT, "public");
const DIST_DIR = path.join(ROOT, "dist");

// ---------- Helpers ----------
function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf-8"));
}

function escapeHtml(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatDate(iso = "") {
  if (!iso) return "";
  const d = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function toEmbedUrl(rawUrl = "") {
  const url = String(rawUrl || "").trim();
  if (!url) return "";
  // Already an embed URL
  if (url.includes("youtube.com/embed/") || url.includes("player.vimeo.com/video/")) {
    return url;
  }
  // YouTube watch?v= / shorts / youtu.be
  const ytMatch = url.match(
    /(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/
  );
  if (ytMatch) {
    return `https://www.youtube.com/embed/${ytMatch[1]}?rel=0&modestbranding=1`;
  }
  // Vimeo
  const vimeoMatch = url.match(/vimeo\.com\/(\d+)/);
  if (vimeoMatch) {
    return `https://player.vimeo.com/video/${vimeoMatch[1]}`;
  }
  return url;
}

function isDirectVideoUrl(url = "") {
  return /\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(String(url).trim());
}

// Clean, zero-dependency Markdown -> HTML renderer
function renderMarkdown(md = "") {
  const lines = String(md || "").replace(/\r\n/g, "\n").split("\n");
  const out = [];
  let inUl = false;
  let inOl = false;

  function closeLists() {
    if (inUl) { out.push("</ul>"); inUl = false; }
    if (inOl) { out.push("</ol>"); inOl = false; }
  }

  function inline(text) {
    let s = escapeHtml(text);
    // Images: ![alt](src)
    s = s.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img src="$2" alt="$1" loading="lazy">');
    // Links: [label](url)
    s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    // Bold
    s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    // Italic
    s = s.replace(/\*([^*]+)\*/g, "<em>$1</em>");
    // Inline code
    s = s.replace(/`([^`]+)`/g, "<code>$1</code>");
    return s;
  }

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const line = raw.trim();

    if (!line) {
      closeLists();
      continue;
    }

    if (line.startsWith("### ")) {
      closeLists();
      out.push(`<h3>${inline(line.slice(4))}</h3>`);
      continue;
    }
    if (line.startsWith("## ")) {
      closeLists();
      out.push(`<h2>${inline(line.slice(3))}</h2>`);
      continue;
    }
    if (line.startsWith("# ")) {
      closeLists();
      out.push(`<h2>${inline(line.slice(2))}</h2>`);
      continue;
    }
    if (line.startsWith("> ")) {
      closeLists();
      out.push(`<blockquote>${inline(line.slice(2))}</blockquote>`);
      continue;
    }
    if (/^[-*]\s+/.test(line)) {
      if (inOl) { out.push("</ol>"); inOl = false; }
      if (!inUl) { out.push("<ul>"); inUl = true; }
      out.push(`<li>${inline(line.replace(/^[-*]\s+/, ""))}</li>`);
      continue;
    }
    if (/^\d+\.\s+/.test(line)) {
      if (inUl) { out.push("</ul>"); inUl = false; }
      if (!inOl) { out.push("<ol>"); inOl = true; }
      out.push(`<li>${inline(line.replace(/^\d+\.\s+/, ""))}</li>`);
      continue;
    }

    closeLists();
    out.push(`<p>${inline(line)}</p>`);
  }

  closeLists();
  return out.join("\n");
}

function storyMediaFlags(story) {
  const hasVideo = Boolean((story.videoFile && story.videoFile.trim()) || (story.videoUrl && story.videoUrl.trim()));
  const hasAudio = Boolean((story.audioFile && story.audioFile.trim()) || (story.audioUrl && story.audioUrl.trim()));
  return { hasVideo, hasAudio };
}

function renderMediaBadges(story) {
  const { hasVideo, hasAudio } = storyMediaFlags(story);
  const badges = [];
  if (story.breaking) badges.push(`<span class="pill pill-crimson">● Breaking</span>`);
  if (hasVideo) badges.push(`<span class="pill pill-amber">▶ Video</span>`);
  if (hasAudio) badges.push(`<span class="pill pill-cyan">♫ Audio</span>`);
  if (!hasVideo && !hasAudio) badges.push(`<span class="pill">Dispatch</span>`);
  return badges.join("");
}

function renderAudioPlayer(story, compact = false) {
  const src = (story.audioFile || story.audioUrl || "").trim();
  if (!src) return "";
  const title = story.audioTitle || story.title;
  const dur = story.audioDuration || "--:--";
  return `
    <div class="audio-player-card" data-audio-player>
      <div class="audio-top">
        <div>
          <span class="pill pill-cyan">♫ Audio Dispatch</span>
          <h3 class="audio-title">${escapeHtml(title)}</h3>
        </div>
        <div class="wave-bars" aria-hidden="true">
          <span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span>
        </div>
      </div>
      <audio preload="metadata" src="${escapeHtml(src)}"></audio>
      <div class="audio-controls">
        <button type="button" class="audio-play-btn" data-audio-play aria-label="Play audio">▶</button>
        <button type="button" class="audio-skip-btn" data-audio-back title="Rewind 10s">-10s</button>
        <button type="button" class="audio-skip-btn" data-audio-fwd title="Forward 10s">+10s</button>
        <div class="audio-progress-wrap">
          <input type="range" class="audio-range" data-audio-range min="0" max="100" value="0" aria-label="Audio timeline">
          <div class="audio-times">
            <span data-audio-current>00:00</span>
            <span data-audio-duration>${escapeHtml(dur)}</span>
          </div>
        </div>
        <button type="button" class="audio-speed-btn" data-audio-speed title="Playback speed">1x</button>
      </div>
      ${compact ? `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding-top:4px;border-top:1px solid var(--border)">
          <a href="/story/${escapeHtml(story.slug)}/" style="font-family:var(--font-mono);font-size:0.76rem;color:var(--amber-bright)">Read Full Story & Transcript →</a>
          <button type="button" class="share-trigger" data-open-share data-share-title="${escapeHtml(story.title)}" data-share-url="/story/${escapeHtml(story.slug)}/" data-share-text="${escapeHtml(story.dek)}">↗ Share</button>
        </div>
      ` : ""}
    </div>
  `;
}

function renderVideoBlock(story) {
  const fileSrc = (story.videoFile || "").trim();
  const urlSrc = (story.videoUrl || "").trim();
  if (!fileSrc && !urlSrc) return "";

  let stageHtml = "";
  if (fileSrc || isDirectVideoUrl(urlSrc)) {
    const src = fileSrc || urlSrc;
    stageHtml = `<video controls playsinline poster="${escapeHtml(story.coverImage || "")}"><source src="${escapeHtml(src)}"></video>`;
  } else {
    const embed = toEmbedUrl(urlSrc);
    stageHtml = `<iframe src="${escapeHtml(embed)}" title="${escapeHtml(story.videoTitle || story.title)}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen loading="lazy"></iframe>`;
  }

  return `
    <div class="video-theater">
      <div class="video-frame-wrap">${stageHtml}</div>
      <div class="video-meta">
        <span class="pill pill-amber">▶ Video Dispatch</span>
        <h3>${escapeHtml(story.videoTitle || story.title)}</h3>
        ${story.videoCaption ? `<p>${escapeHtml(story.videoCaption)}</p>` : ""}
      </div>
    </div>
  `;
}

function renderShareBar(story, site) {
  const relUrl = `/story/${story.slug}/`;
  const absUrl = `${site.siteUrl.replace(/\/$/, "")}${relUrl}`;
  const t = escapeHtml(story.title);
  const d = escapeHtml(story.dek);
  const u = escapeHtml(relUrl);
  return `
    <div class="share-bar" aria-label="Share this story">
      <span class="share-label">Share Story</span>
      <button type="button" class="share-btn" data-share-platform="copy" data-share-url="${u}" data-share-title="${t}" data-share-text="${d}">🔗 Copy Link</button>
      <button type="button" class="share-btn" data-share-platform="x" data-share-url="${u}" data-share-title="${t}" data-share-text="${d}">𝕏 Post</button>
      <button type="button" class="share-btn" data-share-platform="facebook" data-share-url="${u}" data-share-title="${t}" data-share-text="${d}">f Facebook</button>
      <button type="button" class="share-btn" data-share-platform="linkedin" data-share-url="${u}" data-share-title="${t}" data-share-text="${d}">in LinkedIn</button>
      <button type="button" class="share-btn" data-share-platform="whatsapp" data-share-url="${u}" data-share-title="${t}" data-share-text="${d}">💬 WhatsApp</button>
      <button type="button" class="share-btn" data-share-platform="reddit" data-share-url="${u}" data-share-title="${t}" data-share-text="${d}">▲ Reddit</button>
      <button type="button" class="share-btn" data-share-platform="email" data-share-url="${u}" data-share-title="${t}" data-share-text="${d}">✉ Email</button>
      <button type="button" class="share-btn" data-share-platform="native" data-share-url="${u}" data-share-title="${t}" data-share-text="${d}" title="System Share">↗ More</button>
    </div>
  `;
}

function renderStoryCard(story) {
  const { hasVideo, hasAudio } = storyMediaFlags(story);
  const searchBlob = [story.title, story.dek, story.category, story.author, ...(story.tags || [])].join(" ");
  return `
    <article class="story-card" data-story-card data-category="${escapeHtml(story.category)}" data-has-video="${hasVideo}" data-has-audio="${hasAudio}" data-search="${escapeHtml(searchBlob)}">
      <a class="card-thumb" href="/story/${escapeHtml(story.slug)}/">
        <img src="${escapeHtml(story.coverImage || "/uploads/story-shadow-ledger.svg")}" alt="${escapeHtml(story.title)}" loading="lazy">
        <div class="card-media-badges">${renderMediaBadges(story)}</div>
      </a>
      <div class="card-body">
        <div class="meta-line">
          <span style="color:var(--amber)">${escapeHtml(story.category)}</span>
          <span>•</span>
          <span>${formatDate(story.date)}</span>
          ${story.readTime ? `<span>•</span><span>${escapeHtml(story.readTime)}</span>` : ""}
        </div>
        <h3 class="card-title"><a href="/story/${escapeHtml(story.slug)}/">${escapeHtml(story.title)}</a></h3>
        <p class="card-dek">${escapeHtml(story.dek)}</p>
        <div class="card-footer">
          <span class="meta-line"><span class="meta-author">${escapeHtml(story.author)}</span></span>
          <button type="button" class="share-trigger" data-open-share data-share-title="${escapeHtml(story.title)}" data-share-url="/story/${escapeHtml(story.slug)}/" data-share-text="${escapeHtml(story.dek)}">↗ Share</button>
        </div>
      </div>
    </article>
  `;
}

// ---------- Base Layout ----------
function renderLayout({
  site,
  activeNav,
  seoTitle,
  seoDescription,
  ogImage = "/uploads/story-shadow-ledger.svg",
  ogType = "website",
  canonicalPath = "/",
  editTarget = "pages/home",
  showReadingBar = false,
  bodyHtml,
}) {
  const baseUrl = (site.siteUrl || "").replace(/\/$/, "");
  const canonical = `${baseUrl}${canonicalPath}`;
  const absOgImage = ogImage.startsWith("http") ? ogImage : `${baseUrl}${ogImage}`;

  const tickerContent = (site.breakingItems || [])
    .map(
      (item) =>
        `<a class="ticker-item" href="${escapeHtml(item.url)}">${escapeHtml(item.text)}</a><span class="ticker-sep">///</span>`
    )
    .join("");

  const breakingHtml =
    site.breakingEnabled && tickerContent
      ? `
    <div class="breaking-bar">
      <div class="container breaking-inner">
        <span class="breaking-badge"><span class="pulse-dot"></span>${escapeHtml(site.breakingLabel || "BREAKING")}</span>
        <div class="ticker-track-wrap">
          <div class="ticker-track">${tickerContent}${tickerContent}</div>
        </div>
      </div>
    </div>`
      : "";

  const navHtml = (site.navLinks || [])
    .map(
      (link) =>
        `<a class="nav-link${link.id === activeNav ? " active" : ""}" href="${escapeHtml(link.href)}">${escapeHtml(link.label)}</a>`
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(seoTitle)}</title>
  <meta name="description" content="${escapeHtml(seoDescription)}">
  <link rel="canonical" href="${escapeHtml(canonical)}">
  <link rel="alternate" type="application/rss+xml" title="${escapeHtml(site.siteName)} RSS" href="/rss.xml">

  <!-- Open Graph / Social Share Metadata -->
  <meta property="og:site_name" content="${escapeHtml(site.siteName)}">
  <meta property="og:type" content="${escapeHtml(ogType)}">
  <meta property="og:title" content="${escapeHtml(seoTitle)}">
  <meta property="og:description" content="${escapeHtml(seoDescription)}">
  <meta property="og:url" content="${escapeHtml(canonical)}">
  <meta property="og:image" content="${escapeHtml(absOgImage)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(seoTitle)}">
  <meta name="twitter:description" content="${escapeHtml(seoDescription)}">
  <meta name="twitter:image" content="${escapeHtml(absOgImage)}">

  <!-- Editorial Fonts -->
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;600;700&family=Newsreader:ital,opsz,wght@0,6..72,600;0,6..72,700;0,6..72,800;1,6..72,400&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/assets/css/styles.css">
</head>
<body>
  ${showReadingBar ? '<div class="reading-progress" id="reading-progress"></div>' : ""}
  ${breakingHtml}

  <header class="site-header">
    <div class="container header-inner">
      <a class="brand" href="/">
        <span class="brand-mark">C</span>
        <span class="brand-text">
          <span class="brand-name">${escapeHtml(site.siteName)}</span>
          <span class="brand-sub">${escapeHtml(site.accentLabel || site.tagline)}</span>
        </span>
      </a>

      <nav class="main-nav" id="main-nav" aria-label="Primary Navigation">
        ${navHtml}
      </nav>

      <div class="header-actions">
        <a class="btn btn-ghost btn-sm btn-hide-mobile" href="/admin/" title="Open Netlify / GitHub CMS">CMS</a>
        <a class="btn btn-primary btn-sm" href="/contact/">Send a Tip</a>
        <button type="button" class="mobile-menu-btn" id="mobile-menu-btn" aria-label="Toggle Menu" aria-expanded="false">☰</button>
      </div>
    </div>
  </header>

  <main>${bodyHtml}</main>

  <footer class="site-footer">
    <div class="container">
      <div class="footer-grid">
        <div class="footer-col">
          <a class="brand" href="/" style="margin-bottom:14px">
            <span class="brand-mark">C</span>
            <span class="brand-text">
              <span class="brand-name">${escapeHtml(site.siteName)}</span>
              <span class="brand-sub">${escapeHtml(site.tagline)}</span>
            </span>
          </a>
          <p style="color:var(--text-muted);font-size:0.88rem;max-width:340px;margin:0">${escapeHtml(site.footerNote)}</p>
        </div>

        <div class="footer-col">
          <h4>Pages</h4>
          <ul class="footer-links">
            ${(site.navLinks || []).map((l) => `<li><a href="${escapeHtml(l.href)}">${escapeHtml(l.label)}</a></li>`).join("")}
          </ul>
        </div>

        <div class="footer-col">
          <h4>Publishing & Editing</h4>
          <ul class="footer-links">
            <li><a href="/admin/">Netlify / GitHub CMS (/admin)</a></li>
            <li><a href="/studio/">Local Newsroom Studio (/studio)</a></li>
            <li><a href="/rss.xml">RSS News Feed</a></li>
            <li><a href="/contact/">Submit Confidential Tip</a></li>
          </ul>
        </div>

        <div class="footer-col">
          <h4>Follow The Con</h4>
          <ul class="footer-links">
            ${site.social?.twitter ? `<li><a href="${escapeHtml(site.social.twitter)}" target="_blank" rel="noopener">X / Twitter</a></li>` : ""}
            ${site.social?.youtube ? `<li><a href="${escapeHtml(site.social.youtube)}" target="_blank" rel="noopener">YouTube Documentaries</a></li>` : ""}
            ${site.social?.instagram ? `<li><a href="${escapeHtml(site.social.instagram)}" target="_blank" rel="noopener">Instagram</a></li>` : ""}
            <li><a href="/watch-listen/">Podcast & Video Hub</a></li>
          </ul>
        </div>
      </div>

      <div class="footer-bottom">
        <span>${escapeHtml(site.copyright)}</span>
        <span>Built for free hosting on Netlify • Editable via /admin & /studio</span>
      </div>
    </div>
  </footer>

  <!-- Quick Share Modal -->
  <div class="modal-backdrop" id="share-modal" role="dialog" aria-modal="true" aria-labelledby="share-modal-title">
    <div class="modal-card">
      <div class="modal-head">
        <div>
          <span class="eyebrow">Share Dispatch</span>
          <h3 id="share-modal-title" style="margin-top:6px">Share Story</h3>
        </div>
        <button type="button" class="modal-close" id="share-modal-close" aria-label="Close share dialog">×</button>
      </div>
      <div class="share-grid">
        <button type="button" class="share-btn" data-modal-platform="x">𝕏 Share on X</button>
        <button type="button" class="share-btn" data-modal-platform="facebook">f Facebook</button>
        <button type="button" class="share-btn" data-modal-platform="linkedin">in LinkedIn</button>
        <button type="button" class="share-btn" data-modal-platform="whatsapp">💬 WhatsApp</button>
        <button type="button" class="share-btn" data-modal-platform="reddit">▲ Reddit</button>
        <button type="button" class="share-btn" data-modal-platform="email">✉ Email</button>
      </div>
      <div class="copy-link-row">
        <input type="text" id="share-modal-url" readonly aria-label="Story URL">
        <button type="button" class="btn btn-primary btn-sm" id="share-modal-copy">Copy Link</button>
      </div>
    </div>
  </div>

  <!-- Localhost Quick Edit Floating Pill -->
  <a id="floating-edit-btn" class="floating-edit-btn" href="/studio/#${escapeHtml(editTarget)}">✎ Edit This Page</a>

  <!-- Toast -->
  <div id="con-toast" class="toast" role="status" aria-live="polite"></div>

  <script src="/assets/js/app.js"></script>
</body>
</html>`;
}

// ---------- Page Builders ----------
function buildHomePage(site, home, stories) {
  const lead = stories.find((s) => s.slug === home.featuredSlug) || stories.find((s) => s.featured) || stories[0];
  const wireStories = stories.filter((s) => s.slug !== lead?.slug).slice(0, 4);
  const videoStory = stories.find((s) => storyMediaFlags(s).hasVideo);
  const audioStories = stories.filter((s) => storyMediaFlags(s).hasAudio).slice(0, 2);

  const bodyHtml = `
    <section class="hero-section">
      <div class="container hero-grid">
        ${lead ? `
        <article class="hero-lead">
          <a class="hero-media" href="/story/${escapeHtml(lead.slug)}/">
            <img src="${escapeHtml(lead.coverImage)}" alt="${escapeHtml(lead.title)}">
            <div class="hero-media-overlay">
              <div class="badge-row">
                <span class="pill pill-amber">${escapeHtml(home.heroKicker || "LEAD INVESTIGATION")}</span>
                ${renderMediaBadges(lead)}
              </div>
            </div>
          </a>
          <div class="hero-body">
            <div class="meta-line">
              <span style="color:var(--amber)">${escapeHtml(lead.category)}</span>
              <span>•</span>
              <span class="meta-author">${escapeHtml(lead.author)}</span>
              <span>•</span>
              <span>${formatDate(lead.date)}</span>
              <span>•</span>
              <span>${escapeHtml(lead.readTime || "")}</span>
            </div>
            <h1 class="hero-title"><a href="/story/${escapeHtml(lead.slug)}/">${escapeHtml(lead.title)}</a></h1>
            <p class="hero-dek">${escapeHtml(lead.dek)}</p>
            <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:auto;padding-top:8px">
              <a class="btn btn-primary" href="/story/${escapeHtml(lead.slug)}/">Read Investigation →</a>
              <button type="button" class="btn btn-ghost" data-open-share data-share-title="${escapeHtml(lead.title)}" data-share-url="/story/${escapeHtml(lead.slug)}/" data-share-text="${escapeHtml(lead.dek)}">↗ Share Story</button>
            </div>
          </div>
        </article>` : ""}

        <aside class="wire-column" aria-label="Latest Newsroom Wire">
          <div class="wire-header">
            <h2>● Newsroom Wire</h2>
            <a href="/stories/" style="font-family:var(--font-mono);font-size:0.72rem;color:var(--text-soft)">All Stories →</a>
          </div>
          <div class="wire-list">
            ${wireStories
              .map(
                (s) => `
              <a class="wire-item" href="/story/${escapeHtml(s.slug)}/">
                <div class="badge-row">
                  <span style="font-family:var(--font-mono);font-size:0.68rem;color:var(--amber);text-transform:uppercase">${escapeHtml(s.category)}</span>
                  ${renderMediaBadges(s)}
                </div>
                <h3>${escapeHtml(s.title)}</h3>
                <p>${escapeHtml(s.dek)}</p>
                <div class="meta-line">
                  <span>${escapeHtml(s.author)}</span>
                  <span>•</span>
                  <span>${formatDate(s.date)}</span>
                </div>
              </a>`
              )
              .join("")}
          </div>
        </aside>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-head">
          <div>
            <span class="eyebrow">Featured Coverage</span>
            <h2 class="section-title">${escapeHtml(home.latestHeading)}</h2>
            <p class="section-sub">${escapeHtml(home.latestSubheading)}</p>
          </div>
          <a class="btn btn-ghost" href="/stories/">Browse Full Archive →</a>
        </div>
        <div class="stories-grid">
          ${stories.slice(0, 6).map(renderStoryCard).join("")}
        </div>
      </div>
    </section>

    <section class="section section-bordered" style="background:rgba(14,18,26,0.55)">
      <div class="container">
        <div class="section-head">
          <div>
            <span class="eyebrow">Multimedia Evidence</span>
            <h2 class="section-title">${escapeHtml(home.mediaSpotlightHeading)}</h2>
            <p class="section-sub">${escapeHtml(home.mediaSpotlightSubheading)}</p>
          </div>
          <a class="btn btn-primary" href="/watch-listen/">Open Watch & Listen Hub →</a>
        </div>
        <div class="media-spotlight-grid">
          <div>${videoStory ? renderVideoBlock(videoStory) : ""}</div>
          <div class="audio-stack">
            ${audioStories.map((s) => renderAudioPlayer(s, true)).join("")}
          </div>
        </div>
      </div>
    </section>

    <section class="section section-bordered">
      <div class="container">
        <div class="tip-banner">
          <div>
            <span class="eyebrow">${escapeHtml(home.tipBannerKicker)}</span>
            <h2>${escapeHtml(home.tipBannerTitle)}</h2>
            <p>${escapeHtml(home.tipBannerText)}</p>
          </div>
          <a class="btn btn-primary" href="${escapeHtml(home.tipBannerButtonUrl || "/contact/")}">${escapeHtml(home.tipBannerButtonText || "Submit a Tip")} →</a>
        </div>
      </div>
    </section>
  `;

  return renderLayout({
    site,
    activeNav: "home",
    seoTitle: home.seoTitle || site.siteName,
    seoDescription: home.seoDescription || site.description,
    ogImage: lead?.coverImage || "/uploads/story-shadow-ledger.svg",
    canonicalPath: "/",
    editTarget: "pages/home",
    bodyHtml,
  });
}

function buildStoriesPage(site, page, stories) {
  const cats = Array.from(new Set(["All", ...(page.categories || []), ...stories.map((s) => s.category)]));
  const bodyHtml = `
    <section class="page-hero">
      <div class="container">
        <span class="eyebrow">${escapeHtml(page.eyebrow)}</span>
        <h1>${escapeHtml(page.headline)}</h1>
        <p class="lead">${escapeHtml(page.intro)}</p>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="filter-bar">
          <div class="filter-pills" role="tablist" aria-label="Filter stories by category">
            ${cats
              .map(
                (cat, idx) =>
                  `<button type="button" class="filter-btn${idx === 0 ? " active" : ""}" data-filter-category="${escapeHtml(cat)}">${escapeHtml(cat)}</button>`
              )
              .join("")}
          </div>
          <div class="search-controls">
            <select id="filter-media-type" class="input-dark" aria-label="Filter by media format">
              <option value="all">All Media Formats</option>
              <option value="video">With Video</option>
              <option value="audio">With Audio</option>
              <option value="multimedia">Video + Audio</option>
            </select>
            <input id="filter-search" class="input-dark" type="search" placeholder="Search stories, tags, authors...">
          </div>
        </div>

        <div class="meta-line" style="margin-bottom:20px;justify-content:space-between">
          <span id="archive-count">${stories.length} stories</span>
          <span>Click any story to read, listen, watch, or share</span>
        </div>

        <div class="stories-grid" id="stories-archive-grid">
          ${stories.map(renderStoryCard).join("")}
        </div>

        <div id="archive-empty" style="display:none;text-align:center;padding:60px 20px;color:var(--text-muted)">
          <p style="font-size:1.1rem;margin-bottom:8px;color:var(--text)">No stories match your current filters.</p>
          <p style="margin:0">Try switching categories or clearing the search box.</p>
        </div>
      </div>
    </section>
  `;

  return renderLayout({
    site,
    activeNav: "stories",
    seoTitle: page.seoTitle,
    seoDescription: page.seoDescription,
    canonicalPath: "/stories/",
    editTarget: "pages/stories",
    bodyHtml,
  });
}

function buildMediaPage(site, page, stories) {
  const videoStories = stories.filter((s) => storyMediaFlags(s).hasVideo);
  const audioStories = stories.filter((s) => storyMediaFlags(s).hasAudio);
  const firstVideo = videoStories[0];

  let initialStage = "";
  if (firstVideo) {
    const fileSrc = (firstVideo.videoFile || "").trim();
    const urlSrc = (firstVideo.videoUrl || "").trim();
    if (fileSrc || isDirectVideoUrl(urlSrc)) {
      initialStage = `<video controls playsinline poster="${escapeHtml(firstVideo.coverImage || "")}"><source src="${escapeHtml(fileSrc || urlSrc)}"></video>`;
    } else {
      initialStage = `<iframe src="${escapeHtml(toEmbedUrl(urlSrc))}" title="${escapeHtml(firstVideo.videoTitle || firstVideo.title)}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>`;
    }
  }

  const bodyHtml = `
    <section class="page-hero">
      <div class="container">
        <span class="eyebrow">${escapeHtml(page.eyebrow)}</span>
        <h1>${escapeHtml(page.headline)}</h1>
        <p class="lead">${escapeHtml(page.intro)}</p>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-head">
          <div>
            <span class="eyebrow">Cinema Desk</span>
            <h2 class="section-title">${escapeHtml(page.videoSectionTitle)}</h2>
            <p class="section-sub">${escapeHtml(page.videoSectionSubtitle)}</p>
          </div>
        </div>

        ${firstVideo ? `
        <div class="video-hub-grid">
          <div class="video-theater">
            <div class="video-frame-wrap" id="theater-stage">${initialStage}</div>
            <div class="video-meta">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
                <span class="pill pill-amber">▶ Now Playing</span>
                <a id="theater-story-link" href="/story/${escapeHtml(firstVideo.slug)}/" style="font-family:var(--font-mono);font-size:0.78rem;color:var(--amber-bright)">Read Companion Investigation →</a>
              </div>
              <h3 id="theater-title">${escapeHtml(firstVideo.videoTitle || firstVideo.title)}</h3>
              <p id="theater-caption">${escapeHtml(firstVideo.videoCaption || firstVideo.dek)}</p>
            </div>
          </div>

          <div class="playlist-box">
            <div class="playlist-head">Video Queue (${videoStories.length})</div>
            ${videoStories
              .map((s, idx) => {
                const fileSrc = (s.videoFile || "").trim();
                const urlSrc = (s.videoUrl || "").trim();
                const direct = fileSrc || (isDirectVideoUrl(urlSrc) ? urlSrc : "");
                const embed = direct ? "" : toEmbedUrl(urlSrc);
                return `
                <button type="button" class="playlist-item${idx === 0 ? " active" : ""}"
                  data-video-pick
                  data-embed-src="${escapeHtml(embed)}"
                  data-file-src="${escapeHtml(direct)}"
                  data-poster="${escapeHtml(s.coverImage || "")}"
                  data-video-title="${escapeHtml(s.videoTitle || s.title)}"
                  data-video-caption="${escapeHtml(s.videoCaption || s.dek)}"
                  data-story-url="/story/${escapeHtml(s.slug)}/">
                  <img class="playlist-thumb" src="${escapeHtml(s.coverImage)}" alt="">
                  <div>
                    <div class="playlist-item-title">${escapeHtml(s.videoTitle || s.title)}</div>
                    <div class="playlist-item-meta">${escapeHtml(s.category)} • ${formatDate(s.date)}</div>
                  </div>
                </button>`;
              })
              .join("")}
          </div>
        </div>` : `<p style="color:var(--text-muted)">No video stories published yet. Add one in /studio or /admin.</p>`}
      </div>
    </section>

    <section class="section section-bordered" style="background:rgba(14,18,26,0.55)">
      <div class="container">
        <div class="section-head">
          <div>
            <span class="eyebrow">Podcast & Tape Room</span>
            <h2 class="section-title">${escapeHtml(page.audioSectionTitle)}</h2>
            <p class="section-sub">${escapeHtml(page.audioSectionSubtitle)}</p>
          </div>
        </div>

        <div class="audio-hub-grid">
          ${audioStories.map((s) => renderAudioPlayer(s, true)).join("")}
        </div>
      </div>
    </section>
  `;

  return renderLayout({
    site,
    activeNav: "media",
    seoTitle: page.seoTitle,
    seoDescription: page.seoDescription,
    canonicalPath: "/watch-listen/",
    editTarget: "pages/media",
    bodyHtml,
  });
}

function buildAboutPage(site, page) {
  const bodyHtml = `
    <section class="page-hero">
      <div class="container">
        <span class="eyebrow">${escapeHtml(page.eyebrow)}</span>
        <h1>${escapeHtml(page.headline)}</h1>
        <p class="lead">${escapeHtml(page.lead)}</p>

        <div class="stats-grid">
          ${(page.stats || [])
            .map(
              (st) => `
            <div class="stat-card">
              <div class="stat-value">${escapeHtml(st.value)}</div>
              <div class="stat-label">${escapeHtml(st.label)}</div>
            </div>`
            )
            .join("")}
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container" style="max-width:920px">
        <span class="eyebrow">Editorial Mission</span>
        <h2 class="section-title" style="margin-bottom:20px">${escapeHtml(page.missionTitle)}</h2>
        <div class="article-prose" style="margin:0">${renderMarkdown(page.missionBody)}</div>
      </div>
    </section>

    <section class="section section-bordered">
      <div class="container">
        <div class="section-head">
          <div>
            <span class="eyebrow">Standards & Charter</span>
            <h2 class="section-title">How We Verify Every Dispatch</h2>
          </div>
        </div>
        <div class="principles-grid">
          ${(page.principles || [])
            .map(
              (p) => `
            <div class="principle-card">
              <span class="principle-code">PROTOCOL // ${escapeHtml(p.code)}</span>
              <h3>${escapeHtml(p.title)}</h3>
              <p>${escapeHtml(p.text)}</p>
            </div>`
            )
            .join("")}
        </div>
      </div>
    </section>

    <section class="section section-bordered">
      <div class="container">
        <div class="section-head">
          <div>
            <span class="eyebrow">Masthead</span>
            <h2 class="section-title">${escapeHtml(page.teamTitle)}</h2>
          </div>
          <a class="btn btn-primary" href="/contact/">Contact the Desk →</a>
        </div>
        <div class="team-grid">
          ${(page.team || [])
            .map(
              (m) => `
            <div class="team-card">
              <div class="avatar-badge">${escapeHtml(m.initials || m.name.slice(0, 2).toUpperCase())}</div>
              <h3>${escapeHtml(m.name)}</h3>
              <span class="team-role">${escapeHtml(m.role)}</span>
              <p>${escapeHtml(m.bio)}</p>
            </div>`
            )
            .join("")}
        </div>
      </div>
    </section>
  `;

  return renderLayout({
    site,
    activeNav: "about",
    seoTitle: page.seoTitle,
    seoDescription: page.seoDescription,
    canonicalPath: "/about/",
    editTarget: "pages/about",
    bodyHtml,
  });
}

function buildContactPage(site, page) {
  const bodyHtml = `
    <section class="page-hero">
      <div class="container">
        <span class="eyebrow">${escapeHtml(page.eyebrow)}</span>
        <h1>${escapeHtml(page.headline)}</h1>
        <p class="lead">${escapeHtml(page.intro)}</p>
      </div>
    </section>

    <section class="section">
      <div class="container contact-grid">
        <div class="panel">
          <span class="eyebrow">Direct Submission</span>
          <h2 class="section-title" style="margin-bottom:10px;font-size:1.75rem">${escapeHtml(page.formTitle)}</h2>
          <p style="color:var(--text-muted);font-size:0.88rem;margin:0 0 24px">${escapeHtml(page.formDisclaimer)}</p>

          <form id="con-contact-form" name="the-con-tips" method="POST" data-netlify="true" netlify-honeypot="bot-field">
            <input type="hidden" name="form-name" value="the-con-tips">
            <p style="display:none"><label>Don't fill this out: <input name="bot-field"></label></p>

            <div class="form-group">
              <label for="tip-topic">Desk / Topic</label>
              <select id="tip-topic" name="topic" class="input-dark">
                <option value="Confidential Story Tip">Confidential Story Tip / Leak</option>
                <option value="Editorial / Correction">Editorial / Correction</option>
                <option value="Media / Licensing">Video & Audio Licensing</option>
                <option value="General Inquiry">General Inquiry</option>
              </select>
            </div>

            <div class="form-group">
              <label for="tip-name">Your Name (Optional — leave blank to stay anonymous)</label>
              <input id="tip-name" name="name" type="text" class="input-dark" placeholder="Optional alias or full name">
            </div>

            <div class="form-group">
              <label for="tip-email">Reply Email / Signal Contact (Optional)</label>
              <input id="tip-email" name="email" type="text" class="input-dark" placeholder="Optional email or encrypted handle">
            </div>

            <div class="form-group">
              <label for="tip-message">Message / Lead Details *</label>
              <textarea id="tip-message" name="message" class="input-dark" required placeholder="Share details, relevant dates, public record references, or note if you have video/audio files to transfer..."></textarea>
            </div>

            <button type="submit" class="btn btn-primary" style="width:100%">Transmit to Newsroom Desk →</button>
          </form>
        </div>

        <div>
          <div class="desk-list">
            ${(page.desks || [])
              .map(
                (d) => `
              <div class="desk-card">
                <h3>${escapeHtml(d.title)}</h3>
                <a class="desk-email" href="mailto:${escapeHtml(d.email)}">${escapeHtml(d.email)}</a>
                <p>${escapeHtml(d.note)}</p>
              </div>`
              )
              .join("")}
          </div>

          <div class="panel" style="margin-bottom:24px">
            <span class="eyebrow">Encryption</span>
            <h3 style="margin:10px 0 12px;font-family:var(--font-serif);font-size:1.3rem">${escapeHtml(page.pgpTitle)}</h3>
            <div class="pgp-box">
              <span>${escapeHtml(page.pgpKey)}</span>
              <button type="button" class="btn btn-ghost btn-sm" id="copy-pgp-btn" data-pgp="${escapeHtml(page.pgpKey)}">Copy</button>
            </div>
          </div>

          <div class="panel">
            <span class="eyebrow">Source FAQ</span>
            <div style="display:flex;flex-direction:column;gap:18px;margin-top:14px">
              ${(page.faqs || [])
                .map(
                  (f) => `
                <div>
                  <h4 style="margin:0 0 5px;font-size:0.96rem;color:#fff">${escapeHtml(f.q)}</h4>
                  <p style="margin:0;font-size:0.86rem;color:var(--text-soft)">${escapeHtml(f.a)}</p>
                </div>`
                )
                .join("")}
            </div>
          </div>
        </div>
      </div>
    </section>
  `;

  return renderLayout({
    site,
    activeNav: "contact",
    seoTitle: page.seoTitle,
    seoDescription: page.seoDescription,
    canonicalPath: "/contact/",
    editTarget: "pages/contact",
    bodyHtml,
  });
}

function buildStoryPage(site, story, allStories) {
  const related = allStories.filter((s) => s.slug !== story.slug).slice(0, 3);
  const bodyHtml = `
    <article class="article-wrap">
      <div style="margin-bottom:22px">
        <a href="/stories/" style="font-family:var(--font-mono);font-size:0.78rem;color:var(--amber-bright)">← Back to All Stories</a>
      </div>

      <header class="article-header">
        <div class="badge-row">
          <span class="pill pill-amber">${escapeHtml(story.category)}</span>
          ${renderMediaBadges(story)}
        </div>
        <h1 class="article-title">${escapeHtml(story.title)}</h1>
        <p class="article-dek">${escapeHtml(story.dek)}</p>
        <div class="meta-line">
          <span class="meta-author">By ${escapeHtml(story.author)}</span>
          ${story.authorRole ? `<span>(${escapeHtml(story.authorRole)})</span>` : ""}
          <span>•</span>
          <span>Published ${formatDate(story.date)}</span>
          ${story.readTime ? `<span>•</span><span>${escapeHtml(story.readTime)}</span>` : ""}
        </div>
      </header>

      ${renderShareBar(story, site)}

      ${story.coverImage ? `
      <figure class="article-hero-figure">
        <img src="${escapeHtml(story.coverImage)}" alt="${escapeHtml(story.title)}">
        ${story.coverCaption ? `<figcaption>${escapeHtml(story.coverCaption)}</figcaption>` : ""}
      </figure>` : ""}

      ${(story.audioFile || story.audioUrl) ? `
      <div class="article-media-block">
        ${renderAudioPlayer(story, false)}
      </div>` : ""}

      ${(story.videoFile || story.videoUrl) ? `
      <div class="article-media-block">
        ${renderVideoBlock(story)}
      </div>` : ""}

      <div class="article-prose">
        ${renderMarkdown(story.body)}
      </div>

      ${(story.tags && story.tags.length) ? `
      <div class="badge-row" style="margin:30px 0">
        <span class="share-label">Tags</span>
        ${story.tags.map((t) => `<span class="pill">#${escapeHtml(t)}</span>`).join("")}
      </div>` : ""}

      ${renderShareBar(story, site)}
    </article>

    <section class="section section-bordered" style="background:rgba(14,18,26,0.5)">
      <div class="container">
        <div class="section-head">
          <div>
            <span class="eyebrow">Continue Reading</span>
            <h2 class="section-title">More Investigations from The Con</h2>
          </div>
          <a class="btn btn-ghost" href="/stories/">All Stories →</a>
        </div>
        <div class="stories-grid">
          ${related.map(renderStoryCard).join("")}
        </div>
      </div>
    </section>
  `;

  return renderLayout({
    site,
    activeNav: "stories",
    seoTitle: `${story.title} — ${site.siteName}`,
    seoDescription: story.dek || site.description,
    ogImage: story.coverImage || "/uploads/story-shadow-ledger.svg",
    ogType: "article",
    canonicalPath: `/story/${story.slug}/`,
    editTarget: `stories/${story.slug}`,
    showReadingBar: true,
    bodyHtml,
  });
}

function build404Page(site) {
  return renderLayout({
    site,
    activeNav: "",
    seoTitle: `404 — Page Redacted | ${site.siteName}`,
    seoDescription: "The page you requested could not be found.",
    canonicalPath: "/404.html",
    editTarget: "pages/home",
    bodyHtml: `
      <section class="section" style="text-align:center;padding:110px 24px">
        <div class="container" style="max-width:640px">
          <span class="pill pill-crimson" style="margin-bottom:18px">ERROR 404 // RECORD NOT FOUND</span>
          <h1 style="font-family:var(--font-serif);font-size:clamp(2.2rem,5vw,3.4rem);margin:10px 0 14px">This File Has Been Redacted or Moved.</h1>
          <p style="color:var(--text-soft);margin-bottom:28px">Check the URL or head back to the front page of The Con to browse our latest investigations.</p>
          <div style="display:flex;justify-content:center;gap:12px;flex-wrap:wrap">
            <a class="btn btn-primary" href="/">Return to Front Page</a>
            <a class="btn btn-ghost" href="/stories/">Browse All Stories</a>
          </div>
        </div>
      </section>
    `,
  });
}

function buildRss(site, stories) {
  const base = (site.siteUrl || "https://the-con-news.netlify.app").replace(/\/$/, "");
  const items = stories
    .map(
      (s) => `
    <item>
      <title><![CDATA[${s.title}]]></title>
      <link>${base}/story/${s.slug}/</link>
      <guid>${base}/story/${s.slug}/</guid>
      <pubDate>${new Date(`${s.date || "2026-01-01"}T12:00:00Z`).toUTCString()}</pubDate>
      <description><![CDATA[${s.dek || ""}]]></description>
    </item>`
    )
    .join("");
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${escapeHtml(site.siteName)}</title>
    <link>${base}</link>
    <description>${escapeHtml(site.description)}</description>
    ${items}
  </channel>
</rss>`;
}

// ---------- File System Utilities ----------
function copyRecursive(src, dest) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyRecursive(s, d);
    else fs.copyFileSync(s, d);
  }
}

function writeOut(relPath, content) {
  const full = path.join(DIST_DIR, relPath);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, "utf-8");
}

// ---------- Main Build Function ----------
export function buildSite() {
  const t0 = Date.now();
  fs.rmSync(DIST_DIR, { recursive: true, force: true });
  fs.mkdirSync(DIST_DIR, { recursive: true });

  // Copy static assets, uploads, /admin, and /studio
  copyRecursive(PUBLIC_DIR, DIST_DIR);

  // Load content
  const site = readJson(path.join(CONTENT_DIR, "site.json"));
  const home = readJson(path.join(CONTENT_DIR, "pages/home.json"));
  const storiesPage = readJson(path.join(CONTENT_DIR, "pages/stories.json"));
  const mediaPage = readJson(path.join(CONTENT_DIR, "pages/media.json"));
  const aboutPage = readJson(path.join(CONTENT_DIR, "pages/about.json"));
  const contactPage = readJson(path.join(CONTENT_DIR, "pages/contact.json"));

  const storiesDir = path.join(CONTENT_DIR, "stories");
  const stories = fs
    .readdirSync(storiesDir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => {
      const data = readJson(path.join(storiesDir, f));
      return { ...data, _file: f };
    })
    .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));

  // Render the 5 main pages
  writeOut("index.html", buildHomePage(site, home, stories));
  writeOut("stories/index.html", buildStoriesPage(site, storiesPage, stories));
  writeOut("watch-listen/index.html", buildMediaPage(site, mediaPage, stories));
  writeOut("about/index.html", buildAboutPage(site, aboutPage));
  writeOut("contact/index.html", buildContactPage(site, contactPage));

  // Render dedicated pages for every story
  for (const story of stories) {
    if (!story.slug) continue;
    writeOut(`story/${story.slug}/index.html`, buildStoryPage(site, story, stories));
  }

  // Render 404, RSS, and JSON content index
  writeOut("404.html", build404Page(site));
  writeOut("rss.xml", buildRss(site, stories));
  writeOut(
    "api/content.json",
    JSON.stringify(
      {
        site,
        pages: { home, stories: storiesPage, media: mediaPage, about: aboutPage, contact: contactPage },
        stories,
      },
      null,
      2
    )
  );

  const ms = Date.now() - t0;
  console.log(`✓ Built THE CON (${stories.length} stories + 5 core pages) into dist/ in ${ms}ms`);
  return { storyCount: stories.length, ms };
}

// Run directly when executed via CLI
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  buildSite();
}
