/* ==========================================================================
   THE CON — Interactive Frontend Engine
   Share actions, custom Audio Player, Video Theater switcher, Archive filter,
   Reading progress bar, PGP copy, and Local Studio quick-edit hook
   ========================================================================== */

(() => {
  // ---------- Toast Notification ----------
  const toastEl = document.getElementById("con-toast");
  let toastTimer = null;
  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2600);
  }

  // ---------- Mobile Navigation ----------
  const menuBtn = document.getElementById("mobile-menu-btn");
  const mainNav = document.getElementById("main-nav");
  if (menuBtn && mainNav) {
    menuBtn.addEventListener("click", () => {
      const open = mainNav.classList.toggle("open");
      menuBtn.setAttribute("aria-expanded", String(open));
    });
  }

  // ---------- Reading Progress Bar ----------
  const progressBar = document.getElementById("reading-progress");
  if (progressBar) {
    window.addEventListener("scroll", () => {
      const scrollTop = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const pct = docHeight > 0 ? Math.min(100, (scrollTop / docHeight) * 100) : 0;
      progressBar.style.width = `${pct}%`;
    }, { passive: true });
  }

  // ---------- Share System (Inline Bar + Quick Share Modal) ----------
  function buildShareLinks(url, title, text) {
    const u = encodeURIComponent(url);
    const t = encodeURIComponent(title);
    const full = encodeURIComponent(`${title} — ${text || "Read on The Con"}`);
    return {
      x: `https://twitter.com/intent/tweet?text=${t}&url=${u}`,
      facebook: `https://www.facebook.com/sharer/sharer.php?u=${u}`,
      linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${u}`,
      whatsapp: `https://api.whatsapp.com/send?text=${full}%20${u}`,
      reddit: `https://www.reddit.com/submit?url=${u}&title=${t}`,
      email: `mailto:?subject=${t}&body=${full}%0A%0A${u}`
    };
  }

  async function copyText(str, okMsg = "Link copied to clipboard!") {
    try {
      await navigator.clipboard.writeText(str);
      showToast(okMsg);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = str;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      showToast(okMsg);
    }
  }

  function resolveAbsoluteUrl(rawUrl) {
    if (!rawUrl) return window.location.href;
    try {
      return new URL(rawUrl, window.location.origin).href;
    } catch {
      return window.location.href;
    }
  }

  // Inline share buttons (on Story pages)
  document.querySelectorAll("[data-share-platform]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const platform = btn.getAttribute("data-share-platform");
      const url = resolveAbsoluteUrl(btn.getAttribute("data-share-url"));
      const title = btn.getAttribute("data-share-title") || document.title;
      const text = btn.getAttribute("data-share-text") || "";

      if (platform === "copy") {
        await copyText(url, "Story link copied!");
        return;
      }
      if (platform === "native") {
        if (navigator.share) {
          try {
            await navigator.share({ title, text, url });
          } catch {}
        } else {
          await copyText(url, "Story link copied!");
        }
        return;
      }
      const links = buildShareLinks(url, title, text);
      if (links[platform]) {
        window.open(links[platform], "_blank", "noopener,noreferrer,width=640,height=520");
      }
    });
  });

  // Share Modal (from story cards anywhere on site)
  const shareModal = document.getElementById("share-modal");
  const shareModalTitle = document.getElementById("share-modal-title");
  const shareModalUrlInput = document.getElementById("share-modal-url");
  const shareModalCopyBtn = document.getElementById("share-modal-copy");
  const shareModalClose = document.getElementById("share-modal-close");
  let activeShareData = { url: "", title: "", text: "" };

  function openShareModal(title, url, text) {
    if (!shareModal) return;
    activeShareData = {
      title,
      url: resolveAbsoluteUrl(url),
      text: text || ""
    };
    if (shareModalTitle) shareModalTitle.textContent = title;
    if (shareModalUrlInput) shareModalUrlInput.value = activeShareData.url;
    shareModal.classList.add("open");
  }

  document.querySelectorAll("[data-open-share]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      openShareModal(
        btn.getAttribute("data-share-title") || document.title,
        btn.getAttribute("data-share-url") || window.location.href,
        btn.getAttribute("data-share-text") || ""
      );
    });
  });

  if (shareModal) {
    shareModal.querySelectorAll("[data-modal-platform]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const p = btn.getAttribute("data-modal-platform");
        if (p === "native" && navigator.share) {
          try {
            await navigator.share(activeShareData);
            shareModal.classList.remove("open");
          } catch {}
          return;
        }
        const links = buildShareLinks(activeShareData.url, activeShareData.title, activeShareData.text);
        if (links[p]) {
          window.open(links[p], "_blank", "noopener,noreferrer,width=640,height=520");
        }
      });
    });

    if (shareModalCopyBtn) {
      shareModalCopyBtn.addEventListener("click", () => copyText(activeShareData.url, "Story link copied!"));
    }
    if (shareModalClose) {
      shareModalClose.addEventListener("click", () => shareModal.classList.remove("open"));
    }
    shareModal.addEventListener("click", (e) => {
      if (e.target === shareModal) shareModal.classList.remove("open");
    });
  }

  // ---------- Custom Dark Newsroom Audio Players ----------
  const allAudioElements = [];

  function formatTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return "00:00";
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  document.querySelectorAll("[data-audio-player]").forEach((card) => {
    const audio = card.querySelector("audio");
    const playBtn = card.querySelector("[data-audio-play]");
    const backBtn = card.querySelector("[data-audio-back]");
    const fwdBtn = card.querySelector("[data-audio-fwd]");
    const speedBtn = card.querySelector("[data-audio-speed]");
    const range = card.querySelector("[data-audio-range]");
    const currentEl = card.querySelector("[data-audio-current]");
    const durationEl = card.querySelector("[data-audio-duration]");
    if (!audio || !playBtn) return;

    allAudioElements.push({ audio, card, playBtn });
    const speeds = [1, 1.25, 1.5, 2];
    let speedIdx = 0;

    function syncPlayState() {
      const playing = !audio.paused && !audio.ended;
      card.classList.toggle("playing", playing);
      playBtn.textContent = playing ? "❚❚" : "▶";
      playBtn.setAttribute("aria-label", playing ? "Pause audio" : "Play audio");
    }

    playBtn.addEventListener("click", () => {
      if (audio.paused) {
        // Pause any other audio player
        allAudioElements.forEach((other) => {
          if (other.audio !== audio && !other.audio.paused) {
            other.audio.pause();
          }
        });
        audio.play().catch(() => showToast("Audio playback blocked or unavailable."));
      } else {
        audio.pause();
      }
    });

    if (backBtn) {
      backBtn.addEventListener("click", () => {
        audio.currentTime = Math.max(0, audio.currentTime - 10);
      });
    }

    if (fwdBtn) {
      fwdBtn.addEventListener("click", () => {
        audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 10);
      });
    }

    if (speedBtn) {
      speedBtn.addEventListener("click", () => {
        speedIdx = (speedIdx + 1) % speeds.length;
        audio.playbackRate = speeds[speedIdx];
        speedBtn.textContent = `${speeds[speedIdx]}x`;
      });
    }

    audio.addEventListener("loadedmetadata", () => {
      if (durationEl && Number.isFinite(audio.duration)) {
        durationEl.textContent = formatTime(audio.duration);
      }
    });

    audio.addEventListener("timeupdate", () => {
      if (currentEl) currentEl.textContent = formatTime(audio.currentTime);
      if (range && audio.duration) {
        range.value = String((audio.currentTime / audio.duration) * 100);
      }
    });

    audio.addEventListener("play", syncPlayState);
    audio.addEventListener("pause", syncPlayState);
    audio.addEventListener("ended", syncPlayState);

    if (range) {
      range.addEventListener("input", () => {
        if (audio.duration) {
          audio.currentTime = (Number(range.value) / 100) * audio.duration;
        }
      });
    }
  });

  // ---------- Watch & Listen Video Playlist Switcher ----------
  const mainVideoFrame = document.getElementById("theater-stage");
  const mainVideoTitle = document.getElementById("theater-title");
  const mainVideoCaption = document.getElementById("theater-caption");
  const mainVideoStoryLink = document.getElementById("theater-story-link");

  function renderVideoStage(embedSrc, fileSrc, poster) {
    if (!mainVideoFrame) return;
    if (fileSrc) {
      mainVideoFrame.innerHTML = `<video controls playsinline poster="${poster || ""}"><source src="${fileSrc}"></video>`;
    } else if (embedSrc) {
      mainVideoFrame.innerHTML = `<iframe src="${embedSrc}" title="The Con Video Dispatch" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>`;
    }
  }

  document.querySelectorAll("[data-video-pick]").forEach((item) => {
    item.addEventListener("click", () => {
      document.querySelectorAll("[data-video-pick]").forEach((el) => el.classList.remove("active"));
      item.classList.add("active");
      renderVideoStage(
        item.getAttribute("data-embed-src"),
        item.getAttribute("data-file-src"),
        item.getAttribute("data-poster")
      );
      if (mainVideoTitle) mainVideoTitle.textContent = item.getAttribute("data-video-title") || "";
      if (mainVideoCaption) mainVideoCaption.textContent = item.getAttribute("data-video-caption") || "";
      if (mainVideoStoryLink) mainVideoStoryLink.setAttribute("href", item.getAttribute("data-story-url") || "#");
    });
  });

  // ---------- Stories Archive Filtering & Search ----------
  const archiveGrid = document.getElementById("stories-archive-grid");
  if (archiveGrid) {
    const cards = Array.from(archiveGrid.querySelectorAll("[data-story-card]"));
    const catBtns = Array.from(document.querySelectorAll("[data-filter-category]"));
    const mediaSelect = document.getElementById("filter-media-type");
    const searchInput = document.getElementById("filter-search");
    const countEl = document.getElementById("archive-count");
    const emptyEl = document.getElementById("archive-empty");

    let activeCategory = "All";

    function applyFilters() {
      const mediaVal = mediaSelect ? mediaSelect.value : "all";
      const q = (searchInput ? searchInput.value : "").trim().toLowerCase();
      let visible = 0;

      cards.forEach((card) => {
        const cat = card.getAttribute("data-category") || "";
        const hasVideo = card.getAttribute("data-has-video") === "true";
        const hasAudio = card.getAttribute("data-has-audio") === "true";
        const hay = (card.getAttribute("data-search") || "").toLowerCase();

        const catOk = activeCategory === "All" || cat === activeCategory;
        const mediaOk =
          mediaVal === "all" ||
          (mediaVal === "video" && hasVideo) ||
          (mediaVal === "audio" && hasAudio) ||
          (mediaVal === "multimedia" && hasVideo && hasAudio);
        const qOk = !q || hay.includes(q);

        const show = catOk && mediaOk && qOk;
        card.style.display = show ? "" : "none";
        if (show) visible++;
      });

      if (countEl) countEl.textContent = `${visible} ${visible === 1 ? "story" : "stories"}`;
      if (emptyEl) emptyEl.style.display = visible === 0 ? "block" : "none";
    }

    catBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        catBtns.forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        activeCategory = btn.getAttribute("data-filter-category") || "All";
        applyFilters();
      });
    });

    if (mediaSelect) mediaSelect.addEventListener("change", applyFilters);
    if (searchInput) searchInput.addEventListener("input", applyFilters);
  }

  // ---------- PGP Key Copy Button (Contact Page) ----------
  const copyPgpBtn = document.getElementById("copy-pgp-btn");
  if (copyPgpBtn) {
    copyPgpBtn.addEventListener("click", () => {
      const key = copyPgpBtn.getAttribute("data-pgp") || "";
      copyText(key, "PGP fingerprint copied!");
    });
  }

  // ---------- Contact Form Local Preview Feedback ----------
  const contactForm = document.getElementById("con-contact-form");
  if (contactForm) {
    contactForm.addEventListener("submit", (e) => {
      const isLocal = ["localhost", "127.0.0.1"].includes(window.location.hostname);
      if (isLocal) {
        e.preventDefault();
        showToast("Local preview: On Netlify, this submits directly to Netlify Forms!");
        contactForm.reset();
      }
    });
  }

  // ---------- Show Floating "Edit This Page" Pill on Localhost ----------
  const editPill = document.getElementById("floating-edit-btn");
  if (editPill) {
    const isLocal = ["localhost", "127.0.0.1"].includes(window.location.hostname);
    if (isLocal) {
      editPill.style.display = "inline-flex";
    }
  }
})();
