/* ==========================================================================
   THE CON — Live Newsroom Studio Editor
   Edit all 5 pages, Site/Breaking Ticker, Create/Edit/Delete Stories,
   and Upload Images, Video & Audio directly when running `npm run dev`.
   Gracefully falls back to JSON export mode when opened statically.
   ========================================================================== */

(() => {
  const pane = document.getElementById("editor-pane");
  const modeBadge = document.getElementById("studio-mode-badge");
  const storiesListEl = document.getElementById("stories-sidebar-list");
  const storiesCountEl = document.getElementById("stories-count");
  const uploadsCountEl = document.getElementById("uploads-count");
  const fileInput = document.getElementById("hidden-file-input");
  const toastEl = document.getElementById("studio-toast");
  const newStoryBtn = document.getElementById("btn-new-story");

  let state = {
    localEditable: false,
    site: {},
    pages: {},
    stories: [],
    uploads: [],
    activeView: "pages/home",
  };

  let toastTimer = null;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 3000);
  }

  function esc(str = "") {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function slugify(str = "") {
    return String(str)
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function downloadJson(filename, obj) {
    const blob = new Blob([JSON.stringify(obj, null, 2) + "\n"], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
    toast(`Downloaded ${filename} — commit it to your repo or use /admin on Netlify.`);
  }

  // ---------- Load Data ----------
  async function loadContent() {
    try {
      const res = await fetch("/__studio/content", { cache: "no-store" });
      if (!res.ok) throw new Error("Not local dev server");
      const data = await res.json();
      state.localEditable = true;
      state.site = data.site;
      state.pages = data.pages;
      state.stories = data.stories;
      state.uploads = data.uploads || [];
      modeBadge.textContent = "● LIVE LOCAL MODE (Auto-Saves & Rebuilds)";
      modeBadge.className = "mode-badge";
    } catch {
      const res = await fetch("/api/content.json", { cache: "no-store" });
      const data = await res.json();
      state.localEditable = false;
      state.site = data.site;
      state.pages = data.pages;
      state.stories = data.stories;
      state.uploads = [];
      modeBadge.textContent = "STATIC PREVIEW (Use /admin on Netlify to Publish)";
      modeBadge.className = "mode-badge static";
    }

    renderSidebar();
    const hash = window.location.hash.replace(/^#/, "");
    if (hash) state.activeView = hash;
    renderView();
  }

  function renderSidebar() {
    storiesCountEl.textContent = String(state.stories.length);
    uploadsCountEl.textContent = String(state.uploads.length);

    storiesListEl.innerHTML = state.stories
      .map(
        (s) => `
      <button class="side-btn${state.activeView === `stories/${s.slug}` ? " active" : ""}" data-view="stories/${esc(s.slug)}">
        <span class="side-story-title">${esc(s.title)}</span>
        <span class="side-tag">${s.videoUrl || s.videoFile ? "▶" : ""}${s.audioFile || s.audioUrl ? "♫" : ""}</span>
      </button>`
      )
      .join("");

    document.querySelectorAll(".side-btn").forEach((btn) => {
      const v = btn.getAttribute("data-view");
      btn.classList.toggle("active", v === state.activeView);
      btn.onclick = () => {
        state.activeView = v;
        window.location.hash = v;
        renderSidebar();
        renderView();
      };
    });
  }

  // ---------- Media Upload Helper ----------
  function triggerUpload(accept, onUploaded) {
    if (!state.localEditable) {
      toast("Direct file upload works in local dev (`npm run dev`) or via `/admin` on Netlify.");
      return;
    }
    fileInput.accept = accept || "*/*";
    fileInput.value = "";
    fileInput.onchange = async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      toast(`Uploading ${file.name}...`);
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const base64 = String(reader.result).split(",")[1];
          const res = await fetch("/__studio/upload", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ filename: file.name, dataBase64: base64 }),
          });
          const out = await res.json();
          if (!res.ok) throw new Error(out.error || "Upload failed");
          toast(`Uploaded ${out.name}!`);
          // Refresh uploads list
          const fresh = await fetch("/__studio/content").then((r) => r.json());
          state.uploads = fresh.uploads || [];
          uploadsCountEl.textContent = String(state.uploads.length);
          onUploaded(out.url);
        } catch (err) {
          toast(`Upload error: ${err.message}`);
        }
      };
      reader.readAsDataURL(file);
    };
    fileInput.click();
  }

  function staticBannerHtml() {
    if (state.localEditable) return "";
    return `
      <div class="notice-banner">
        <strong>Deployed Static Mode:</strong> You are viewing Studio on a static server.
        To publish edits & upload media live on Netlify for free, open <a href="/admin/" style="text-decoration:underline;color:#fff"><strong>/admin (Netlify + GitHub CMS)</strong></a> — or run <code>npm run dev</code> on your computer for instant local Studio saving. Clicking Save here downloads the updated JSON file.
      </div>`;
  }

  // ---------- Story Editor ----------
  function renderStoryEditor(storyObj, isNew = false) {
    const s = storyObj || {
      title: "",
      slug: "",
      dek: "",
      category: "Investigations",
      author: "The Con Desk",
      authorRole: "Investigative Reporter",
      date: new Date().toISOString().slice(0, 10),
      readTime: "6 min read",
      featured: false,
      breaking: false,
      coverImage: "/uploads/story-shadow-ledger.svg",
      coverCaption: "",
      videoTitle: "",
      videoUrl: "",
      videoFile: "",
      videoCaption: "",
      audioTitle: "",
      audioFile: "",
      audioUrl: "",
      audioDuration: "",
      tags: ["Investigation"],
      body: "## Start Your Investigation\n\nWrite your story here using Markdown...\n\n> Add a striking pull quote like this.\n",
    };

    pane.innerHTML = `
      ${staticBannerHtml()}
      <div class="editor-head">
        <div>
          <h1>${isNew ? "Compose New Story" : "Edit Story"}</h1>
          <p>${isNew ? "Add headlines, images, video, audio, and full story copy." : `Live URL: <a href="/story/${esc(s.slug)}/" target="_blank" style="color:var(--amber-bright)">/story/${esc(s.slug)}/ ↗</a>`}</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          ${!isNew ? `<button type="button" class="btn btn-danger" id="btn-delete-story">Delete Story</button>` : ""}
          <button type="button" class="btn btn-primary" id="btn-save-story">Save & Publish Story</button>
        </div>
      </div>

      <form id="story-form">
        <div class="card">
          <h2>Headline & Metadata</h2>
          <div class="field">
            <label>Headline / Title *</label>
            <input type="text" name="title" value="${esc(s.title)}" required placeholder="Enter commanding investigative headline">
          </div>
          <div class="grid-2">
            <div class="field">
              <label>URL Slug *</label>
              <input type="text" name="slug" value="${esc(s.slug)}" required placeholder="auto-generated-from-title">
            </div>
            <div class="field">
              <label>Category</label>
              <input type="text" name="category" value="${esc(s.category)}" list="cat-suggestions">
              <datalist id="cat-suggestions">
                <option value="Investigations"></option>
                <option value="Follow the Money"></option>
                <option value="Tech & Power"></option>
                <option value="Audio Docs"></option>
                <option value="Media Forensics"></option>
                <option value="Culture"></option>
                <option value="Opinion"></option>
              </datalist>
            </div>
          </div>
          <div class="field">
            <label>Summary / Dek</label>
            <textarea name="dek" style="min-height:76px">${esc(s.dek)}</textarea>
          </div>
          <div class="grid-2">
            <div class="field"><label>Author</label><input type="text" name="author" value="${esc(s.author)}"></div>
            <div class="field"><label>Author Role</label><input type="text" name="authorRole" value="${esc(s.authorRole)}"></div>
            <div class="field"><label>Publish Date</label><input type="date" name="date" value="${esc(s.date)}"></div>
            <div class="field"><label>Read Time</label><input type="text" name="readTime" value="${esc(s.readTime)}"></div>
          </div>
          <div class="field">
            <label>Tags (comma-separated)</label>
            <input type="text" name="tags" value="${esc((s.tags || []).join(", "))}">
          </div>
          <div class="check-row">
            <label class="check-label"><input type="checkbox" name="featured" ${s.featured ? "checked" : ""}> Featured Investigation</label>
            <label class="check-label"><input type="checkbox" name="breaking" ${s.breaking ? "checked" : ""}> Breaking Badge</label>
          </div>
        </div>

        <div class="card">
          <h2>Cover Image</h2>
          <div class="field">
            <label>Cover Image Path or URL</label>
            <div class="upload-row">
              <input type="text" name="coverImage" id="f-coverImage" value="${esc(s.coverImage)}">
              <button type="button" class="btn btn-sm" id="upload-cover-btn">⬆ Upload Image</button>
            </div>
          </div>
          <div class="field">
            <label>Image Caption</label>
            <input type="text" name="coverCaption" value="${esc(s.coverCaption)}">
          </div>
          <div class="media-preview" id="cover-preview">
            ${s.coverImage ? `<img src="${esc(s.coverImage)}" alt="Cover preview">` : ""}
          </div>
        </div>

        <div class="card">
          <h2>Video Attachment (Optional — YouTube/Vimeo Link OR Uploaded MP4/WebM)</h2>
          <div class="field">
            <label>Video Title</label>
            <input type="text" name="videoTitle" value="${esc(s.videoTitle)}">
          </div>
          <div class="grid-2">
            <div class="field">
              <label>YouTube / Vimeo / External Video URL</label>
              <input type="text" name="videoUrl" value="${esc(s.videoUrl)}" placeholder="https://www.youtube.com/watch?v=...">
            </div>
            <div class="field">
              <label>Or Upload Video File (.mp4 / .webm)</label>
              <div class="upload-row">
                <input type="text" name="videoFile" id="f-videoFile" value="${esc(s.videoFile)}">
                <button type="button" class="btn btn-sm" id="upload-video-btn">⬆ Upload Video</button>
              </div>
            </div>
          </div>
          <div class="field">
            <label>Video Caption</label>
            <input type="text" name="videoCaption" value="${esc(s.videoCaption)}">
          </div>
        </div>

        <div class="card">
          <h2>Audio Attachment (Optional — Upload MP3/WAV OR External Audio URL)</h2>
          <div class="grid-2">
            <div class="field">
              <label>Audio Dispatch / Podcast Title</label>
              <input type="text" name="audioTitle" value="${esc(s.audioTitle)}">
            </div>
            <div class="field">
              <label>Duration (e.g. 08:30)</label>
              <input type="text" name="audioDuration" value="${esc(s.audioDuration)}">
            </div>
          </div>
          <div class="grid-2">
            <div class="field">
              <label>Uploaded Audio File (.mp3 / .wav / .m4a)</label>
              <div class="upload-row">
                <input type="text" name="audioFile" id="f-audioFile" value="${esc(s.audioFile)}">
                <button type="button" class="btn btn-sm" id="upload-audio-btn">⬆ Upload Audio</button>
              </div>
            </div>
            <div class="field">
              <label>Or External Audio URL</label>
              <input type="text" name="audioUrl" value="${esc(s.audioUrl)}" placeholder="https://.../episode.mp3">
            </div>
          </div>
          <div class="media-preview" id="audio-preview">
            ${(s.audioFile || s.audioUrl) ? `<audio controls src="${esc(s.audioFile || s.audioUrl)}"></audio>` : ""}
          </div>
        </div>

        <div class="card">
          <h2>Story Body (Markdown)</h2>
          <div class="md-toolbar">
            <button type="button" class="btn btn-sm" data-md="## Heading\n">H2</button>
            <button type="button" class="btn btn-sm" data-md="### Subheading\n">H3</button>
            <button type="button" class="btn btn-sm" data-md="**bold text**">Bold</button>
            <button type="button" class="btn btn-sm" data-md="*italic*">Italic</button>
            <button type="button" class="btn btn-sm" data-md='> "Pull quote goes here."\n'>Quote</button>
            <button type="button" class="btn btn-sm" data-md="- Bullet point\n">Bullet</button>
            <button type="button" class="btn btn-sm" id="insert-inline-img-btn">🖼 Upload & Insert Image</button>
          </div>
          <div class="field">
            <textarea name="body" id="story-body-ta" class="body-editor">${esc(s.body)}</textarea>
          </div>
        </div>
      </form>
    `;

    const form = document.getElementById("story-form");
    const titleInput = form.elements.title;
    const slugInput = form.elements.slug;
    const bodyTa = document.getElementById("story-body-ta");

    if (isNew) {
      titleInput.addEventListener("input", () => {
        slugInput.value = slugify(titleInput.value);
      });
    }

    document.getElementById("upload-cover-btn").onclick = () =>
      triggerUpload("image/*", (url) => {
        document.getElementById("f-coverImage").value = url;
        document.getElementById("cover-preview").innerHTML = `<img src="${esc(url)}" alt="Cover preview">`;
      });

    document.getElementById("upload-video-btn").onclick = () =>
      triggerUpload("video/*", (url) => {
        document.getElementById("f-videoFile").value = url;
      });

    document.getElementById("upload-audio-btn").onclick = () =>
      triggerUpload("audio/*", (url) => {
        document.getElementById("f-audioFile").value = url;
        document.getElementById("audio-preview").innerHTML = `<audio controls src="${esc(url)}"></audio>`;
      });

    document.getElementById("insert-inline-img-btn").onclick = () =>
      triggerUpload("image/*", (url) => {
        bodyTa.value += `\n\n![Photo caption](${url})\n`;
      });

    pane.querySelectorAll("[data-md]").forEach((btn) => {
      btn.onclick = () => {
        const snippet = btn.getAttribute("data-md");
        const start = bodyTa.selectionStart;
        const end = bodyTa.selectionEnd;
        bodyTa.value = bodyTa.value.slice(0, start) + snippet + bodyTa.value.slice(end);
        bodyTa.focus();
      };
    });

    document.getElementById("btn-save-story").onclick = async () => {
      const fd = new FormData(form);
      const payload = {
        _file: s._file || "",
        slug: slugify(fd.get("slug") || fd.get("title")),
        title: String(fd.get("title") || "").trim(),
        dek: String(fd.get("dek") || "").trim(),
        category: String(fd.get("category") || "Investigations").trim(),
        author: String(fd.get("author") || "The Con Desk").trim(),
        authorRole: String(fd.get("authorRole") || "").trim(),
        date: String(fd.get("date") || new Date().toISOString().slice(0, 10)),
        readTime: String(fd.get("readTime") || "5 min read").trim(),
        featured: form.elements.featured.checked,
        breaking: form.elements.breaking.checked,
        coverImage: String(fd.get("coverImage") || "").trim(),
        coverCaption: String(fd.get("coverCaption") || "").trim(),
        mediaType:
          (fd.get("videoUrl") || fd.get("videoFile")) && (fd.get("audioFile") || fd.get("audioUrl"))
            ? "multimedia"
            : fd.get("videoUrl") || fd.get("videoFile")
            ? "video"
            : fd.get("audioFile") || fd.get("audioUrl")
            ? "audio"
            : "article",
        videoTitle: String(fd.get("videoTitle") || "").trim(),
        videoUrl: String(fd.get("videoUrl") || "").trim(),
        videoFile: String(fd.get("videoFile") || "").trim(),
        videoCaption: String(fd.get("videoCaption") || "").trim(),
        audioTitle: String(fd.get("audioTitle") || "").trim(),
        audioFile: String(fd.get("audioFile") || "").trim(),
        audioUrl: String(fd.get("audioUrl") || "").trim(),
        audioDuration: String(fd.get("audioDuration") || "").trim(),
        tags: String(fd.get("tags") || "")
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        body: String(fd.get("body") || ""),
      };

      if (!payload.title) {
        toast("Please enter a headline first.");
        return;
      }

      if (!state.localEditable) {
        const clean = { ...payload };
        delete clean._file;
        downloadJson(`${payload.date}-${payload.slug}.json`, clean);
        return;
      }

      const res = await fetch("/__studio/save-story", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const out = await res.json();
      if (!res.ok) return toast(`Error: ${out.error}`);
      toast(`Saved & rebuilt in ${out.ms}ms!`);
      state.activeView = `stories/${out.slug}`;
      window.location.hash = state.activeView;
      await loadContent();
    };

    const delBtn = document.getElementById("btn-delete-story");
    if (delBtn) {
      delBtn.onclick = async () => {
        if (!confirm(`Delete "${s.title}" permanently?`)) return;
        if (!state.localEditable) return toast("Delete stories in /admin on Netlify or locally via `npm run dev`.");
        const res = await fetch(`/__studio/delete-story/${encodeURIComponent(s._file)}`, { method: "DELETE" });
        if (!res.ok) return toast("Could not delete story.");
        toast("Story deleted and site rebuilt.");
        state.activeView = "pages/home";
        window.location.hash = state.activeView;
        await loadContent();
      };
    }
  }

  // ---------- Generic Structured Page Editor (All 5 Pages + Site Settings) ----------
  function renderStructuredEditor(title, liveUrl, dataObj, onSave, jsonFileName) {
    const simpleFields = [];
    const complexFields = [];

    Object.entries(dataObj).forEach(([k, v]) => {
      if (typeof v === "string" || typeof v === "boolean") simpleFields.push([k, v]);
      else complexFields.push([k, v]);
    });

    pane.innerHTML = `
      ${staticBannerHtml()}
      <div class="editor-head">
        <div>
          <h1>Edit ${esc(title)}</h1>
          <p>Changes update the live page instantly when saved. <a href="${esc(liveUrl)}" target="_blank" style="color:var(--amber-bright)">Preview ${esc(liveUrl)} ↗</a></p>
        </div>
        <button type="button" class="btn btn-primary" id="btn-save-page">Save & Rebuild Page</button>
      </div>

      <form id="page-form">
        <div class="card">
          <h2>Page Content & Copy</h2>
          ${simpleFields
            .map(([k, v]) => {
              if (typeof v === "boolean") {
                return `<div class="check-row"><label class="check-label"><input type="checkbox" data-key="${esc(k)}" ${v ? "checked" : ""}> ${esc(k)}</label></div>`;
              }
              const isLong = v.length > 90 || v.includes("\n") || k.toLowerCase().includes("body") || k.toLowerCase().includes("intro") || k.toLowerCase().includes("description") || k.toLowerCase().includes("lead") || k.toLowerCase().includes("text");
              return `
                <div class="field">
                  <label>${esc(k)}</label>
                  ${
                    isLong
                      ? `<textarea data-key="${esc(k)}">${esc(v)}</textarea>`
                      : `<input type="text" data-key="${esc(k)}" value="${esc(v)}">`
                  }
                </div>`;
            })
            .join("")}
        </div>

        ${complexFields.length ? `
        <div class="card">
          <h2>Structured Lists & Sections (JSON)</h2>
          <p style="color:var(--muted);font-size:0.84rem;margin:0 0 14px">Edit lists like team bios, editorial principles, breaking news ticker items, categories, or desks below (or use the visual form fields in <code>/admin</code>).</p>
          ${complexFields
            .map(
              ([k, v]) => `
            <div class="field">
              <label>${esc(k)}</label>
              <textarea data-json-key="${esc(k)}" style="min-height:170px;font-family:var(--font-mono);font-size:0.82rem">${esc(JSON.stringify(v, null, 2))}</textarea>
            </div>`
            )
            .join("")}
        </div>` : ""}
      </form>
    `;

    document.getElementById("btn-save-page").onclick = async () => {
      const updated = {};
      pane.querySelectorAll("[data-key]").forEach((el) => {
        const k = el.getAttribute("data-key");
        updated[k] = el.type === "checkbox" ? el.checked : el.value;
      });
      try {
        pane.querySelectorAll("[data-json-key]").forEach((el) => {
          const k = el.getAttribute("data-json-key");
          updated[k] = JSON.parse(el.value);
        });
      } catch (err) {
        return toast(`Invalid JSON in a list field: ${err.message}`);
      }

      if (!state.localEditable) {
        downloadJson(jsonFileName, updated);
        return;
      }
      await onSave(updated);
    };
  }

  // ---------- Media Library View ----------
  function renderUploadsView() {
    pane.innerHTML = `
      ${staticBannerHtml()}
      <div class="editor-head">
        <div>
          <h1>Media Library (Images, Video & Audio)</h1>
          <p>Upload photos, MP4/WebM clips, or MP3/WAV audio files to <code>/uploads/</code> and copy their path into any story.</p>
        </div>
        <button type="button" class="btn btn-primary" id="btn-upload-any">⬆ Upload Image / Video / Audio</button>
      </div>

      <div class="media-grid">
        ${state.uploads
          .map(
            (u) => `
          <div class="media-tile">
            <div class="media-tile-preview">
              ${
                u.kind === "image"
                  ? `<img src="${esc(u.url)}" alt="">`
                  : u.kind === "audio"
                  ? `<div style="padding:14px;text-align:center;width:100%"><div style="color:var(--amber);font-size:1.5rem;margin-bottom:8px">♫</div><audio controls src="${esc(u.url)}" style="width:100%"></audio></div>`
                  : u.kind === "video"
                  ? `<video controls src="${esc(u.url)}" style="width:100%;height:100%"></video>`
                  : `<span style="color:var(--muted)">FILE</span>`
              }
            </div>
            <div class="media-tile-info">
              <div class="media-tile-name">${esc(u.url)}</div>
              <button type="button" class="btn btn-sm" data-copy-path="${esc(u.url)}">Copy Path</button>
            </div>
          </div>`
          )
          .join("")}
      </div>
    `;

    document.getElementById("btn-upload-any").onclick = () =>
      triggerUpload("image/*,video/*,audio/*", () => renderUploadsView());

    pane.querySelectorAll("[data-copy-path]").forEach((btn) => {
      btn.onclick = async () => {
        const p = btn.getAttribute("data-copy-path");
        await navigator.clipboard.writeText(p);
        toast(`Copied ${p}`);
      };
    });
  }

  // ---------- Main View Router ----------
  function renderView() {
    const v = state.activeView;
    if (v === "stories/__new") {
      renderStoryEditor(null, true);
      return;
    }
    if (v.startsWith("stories/")) {
      const slug = v.replace("stories/", "");
      const story = state.stories.find((s) => s.slug === slug);
      renderStoryEditor(story || null, !story);
      return;
    }
    if (v === "site") {
      renderStructuredEditor(
        "Site Settings & Breaking Ticker",
        "/",
        state.site,
        async (updated) => {
          const res = await fetch("/__studio/save-site", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(updated),
          });
          const out = await res.json();
          toast(`Site settings saved & rebuilt in ${out.ms}ms!`);
          await loadContent();
        },
        "site.json"
      );
      return;
    }
    if (v === "uploads") {
      renderUploadsView();
      return;
    }

    const pageMap = {
      "pages/home": { key: "home", title: "Page 1: Home", url: "/" },
      "pages/stories": { key: "stories", title: "Page 2: Stories Archive", url: "/stories/" },
      "pages/media": { key: "media", title: "Page 3: Watch & Listen", url: "/watch-listen/" },
      "pages/about": { key: "about", title: "Page 4: About Newsroom", url: "/about/" },
      "pages/contact": { key: "contact", title: "Page 5: Contact / Tips", url: "/contact/" },
    };
    const meta = pageMap[v] || pageMap["pages/home"];
    renderStructuredEditor(
      meta.title,
      meta.url,
      state.pages[meta.key] || {},
      async (updated) => {
        const res = await fetch(`/__studio/save-page/${meta.key}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(updated),
        });
        const out = await res.json();
        toast(`${meta.title} saved & rebuilt in ${out.ms}ms!`);
        await loadContent();
      },
      `${meta.key}.json`
    );
  }

  newStoryBtn.onclick = () => {
    state.activeView = "stories/__new";
    window.location.hash = state.activeView;
    renderSidebar();
    renderView();
  };

  loadContent();
})();
