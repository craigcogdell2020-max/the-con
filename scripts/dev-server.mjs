import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildSite } from "./build.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const CONTENT_DIR = path.join(ROOT, "content");
const PUBLIC_UPLOADS = path.join(ROOT, "public", "uploads");
const DIST_DIR = path.join(ROOT, "dist");
const PORT = Number(process.env.PORT || 4321);

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".yml": "text/yaml; charset=utf-8",
  ".yaml": "text/yaml; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".m4a": "audio/mp4",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".ico": "image/x-icon",
};

function sendJson(res, status, obj) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(obj));
}

function readRequestBody(req, maxBytes = 60 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error("Payload too large (max 60MB)"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function sanitizeSlug(str = "") {
  return String(str)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "") || `story-${Date.now()}`;
}

function sanitizeFilename(name = "") {
  const ext = path.extname(name).toLowerCase().replace(/[^a-z0-9.]/g, "");
  const base = path
    .basename(name, path.extname(name))
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "") || "upload";
  return `${base}-${Date.now().toString(36)}${ext}`;
}

function listUploads() {
  if (!fs.existsSync(PUBLIC_UPLOADS)) return [];
  return fs
    .readdirSync(PUBLIC_UPLOADS)
    .filter((f) => !f.startsWith("."))
    .map((f) => {
      const stat = fs.statSync(path.join(PUBLIC_UPLOADS, f));
      const ext = path.extname(f).toLowerCase();
      let kind = "file";
      if ([".jpg", ".jpeg", ".png", ".webp", ".gif", ".svg"].includes(ext)) kind = "image";
      else if ([".mp4", ".webm", ".mov"].includes(ext)) kind = "video";
      else if ([".mp3", ".wav", ".ogg", ".m4a"].includes(ext)) kind = "audio";
      return { name: f, url: `/uploads/${f}`, kind, size: stat.size, mtime: stat.mtimeMs };
    })
    .sort((a, b) => b.mtime - a.mtime);
}

function loadAllContent() {
  const site = JSON.parse(fs.readFileSync(path.join(CONTENT_DIR, "site.json"), "utf-8"));
  const pageNames = ["home", "stories", "media", "about", "contact"];
  const pages = {};
  for (const name of pageNames) {
    pages[name] = JSON.parse(fs.readFileSync(path.join(CONTENT_DIR, "pages", `${name}.json`), "utf-8"));
  }
  const storiesDir = path.join(CONTENT_DIR, "stories");
  const stories = fs
    .readdirSync(storiesDir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => ({ ...JSON.parse(fs.readFileSync(path.join(storiesDir, f), "utf-8")), _file: f }))
    .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));

  return { site, pages, stories, uploads: listUploads(), localEditable: true };
}

// Initial build
buildSite();

const server = http.createServer(async (req, res) => {
  try {
    const reqUrl = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    const pathname = decodeURIComponent(reqUrl.pathname);

    // ---------- Local Studio API Endpoints ----------
    if (pathname === "/__studio/content" && req.method === "GET") {
      return sendJson(res, 200, loadAllContent());
    }

    if (pathname === "/__studio/save-site" && req.method === "POST") {
      const raw = await readRequestBody(req);
      const data = JSON.parse(raw.toString("utf-8"));
      fs.writeFileSync(path.join(CONTENT_DIR, "site.json"), JSON.stringify(data, null, 2) + "\n", "utf-8");
      const info = buildSite();
      return sendJson(res, 200, { ok: true, ...info });
    }

    if (pathname.startsWith("/__studio/save-page/") && req.method === "POST") {
      const pageName = pathname.replace("/__studio/save-page/", "").replace(/[^a-z]/g, "");
      if (!["home", "stories", "media", "about", "contact"].includes(pageName)) {
        return sendJson(res, 400, { error: "Invalid page name" });
      }
      const raw = await readRequestBody(req);
      const data = JSON.parse(raw.toString("utf-8"));
      fs.writeFileSync(path.join(CONTENT_DIR, "pages", `${pageName}.json`), JSON.stringify(data, null, 2) + "\n", "utf-8");
      const info = buildSite();
      return sendJson(res, 200, { ok: true, pageName, ...info });
    }

    if (pathname === "/__studio/save-story" && req.method === "POST") {
      const raw = await readRequestBody(req);
      const payload = JSON.parse(raw.toString("utf-8"));
      const existingFile = payload._file ? path.basename(payload._file) : "";
      const storyData = { ...payload };
      delete storyData._file;
      storyData.slug = sanitizeSlug(storyData.slug || storyData.title);

      const fileName = existingFile && existingFile.endsWith(".json")
        ? existingFile
        : `${storyData.date || "2026-01-01"}-${storyData.slug}.json`;

      fs.writeFileSync(
        path.join(CONTENT_DIR, "stories", fileName),
        JSON.stringify(storyData, null, 2) + "\n",
        "utf-8"
      );
      const info = buildSite();
      return sendJson(res, 200, { ok: true, fileName, slug: storyData.slug, ...info });
    }

    if (pathname.startsWith("/__studio/delete-story/") && req.method === "DELETE") {
      const fileName = path.basename(pathname.replace("/__studio/delete-story/", ""));
      const full = path.join(CONTENT_DIR, "stories", fileName);
      if (!fileName.endsWith(".json") || !fs.existsSync(full)) {
        return sendJson(res, 404, { error: "Story file not found" });
      }
      fs.unlinkSync(full);
      const info = buildSite();
      return sendJson(res, 200, { ok: true, ...info });
    }

    if (pathname === "/__studio/upload" && req.method === "POST") {
      const raw = await readRequestBody(req);
      const { filename, dataBase64 } = JSON.parse(raw.toString("utf-8"));
      if (!filename || !dataBase64) {
        return sendJson(res, 400, { error: "Missing filename or file data" });
      }
      const safeName = sanitizeFilename(filename);
      fs.mkdirSync(PUBLIC_UPLOADS, { recursive: true });
      const buf = Buffer.from(dataBase64, "base64");
      fs.writeFileSync(path.join(PUBLIC_UPLOADS, safeName), buf);
      // Mirror immediately into dist/uploads
      const distUploads = path.join(DIST_DIR, "uploads");
      fs.mkdirSync(distUploads, { recursive: true });
      fs.writeFileSync(path.join(distUploads, safeName), buf);
      return sendJson(res, 200, { ok: true, name: safeName, url: `/uploads/${safeName}`, size: buf.length });
    }

    // ---------- Static File Serving from dist/ ----------
    let rel = pathname;
    if (rel.endsWith("/")) rel += "index.html";
    let filePath = path.join(DIST_DIR, rel);

    if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
      filePath = path.join(filePath, "index.html");
    }

    if (!fs.existsSync(filePath)) {
      const notFoundPath = path.join(DIST_DIR, "404.html");
      res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" });
      res.end(fs.existsSync(notFoundPath) ? fs.readFileSync(notFoundPath) : "404 Not Found");
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || "application/octet-stream";
    const stat = fs.statSync(filePath);

    // Support HTTP Range requests for smooth HTML5 audio & video scrubbing!
    const range = req.headers.range;
    if (range) {
      const parts = range.replace(/bytes=/, "").split("-");
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
      const chunkSize = end - start + 1;
      res.writeHead(206, {
        "Content-Range": `bytes ${start}-${end}/${stat.size}`,
        "Accept-Ranges": "bytes",
        "Content-Length": chunkSize,
        "Content-Type": contentType,
      });
      fs.createReadStream(filePath, { start, end }).pipe(res);
      return;
    }

    res.writeHead(200, {
      "Content-Type": contentType,
      "Content-Length": stat.size,
      "Accept-Ranges": "bytes",
      "Cache-Control": "no-cache",
    });
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    console.error("Server error:", err);
    sendJson(res, 500, { error: err.message || "Internal Server Error" });
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`\n  THE CON — Local Newsroom Server Running`);
  console.log(`  ───────────────────────────────────────────────`);
  console.log(`  Live Site:        http://localhost:${PORT}/`);
  console.log(`  Live Studio CMS:  http://localhost:${PORT}/studio/`);
  console.log(`  Netlify Git CMS:  http://localhost:${PORT}/admin/\n`);
});
