const express = require("express");
const cors = require("cors");
const { spawn } = require("child_process");
const path = require("path");
const fs = require("fs");
const os = require("os");

const PORT = 3000;
const app = express();
const downloadsDir = process.env.DOWNLOADS_DIR || path.join(os.homedir(), "Downloads", "YTMusic");

function isAllowedCorsOrigin(origin) {
  if (!origin || origin.startsWith("chrome-extension://")) {
    return true;
  }

  try {
    const parsed = new URL(origin);
    return ["localhost", "127.0.0.1", "::1", "[::1]"].includes(parsed.hostname);
  } catch {
    return false;
  }
}

const allowCorsOrigin = (origin, callback) => {
  const allowed = isAllowedCorsOrigin(origin);
  callback(allowed ? null : new Error("Origin not allowed"), allowed);
};

app.use(cors({ origin: allowCorsOrigin }));
app.use(express.json({ limit: "5mb" }));

app.get("/health", (_req, res) => {
  res.json({ ok: true, downloadsDir });
});

function ensureDownloadsDir() {
  if (!fs.existsSync(downloadsDir)) {
    fs.mkdirSync(downloadsDir, { recursive: true });
  }
}

function removeLegacyCookiesFile() {
  const legacyPath = path.join(__dirname, "cookies.txt");
  if (fs.existsSync(legacyPath)) {
    fs.unlinkSync(legacyPath);
  }
}

function formatNetscapeCookies(cookies) {
  let content = "# Netscape HTTP Cookie File\n# Generated for yt-dlp.\n\n";

  cookies.forEach((cookie) => {
    const domain = cookie.domain;
    const includeSubdomains = domain.startsWith(".") ? "TRUE" : "FALSE";
    const secure = cookie.secure ? "TRUE" : "FALSE";
    const expiration = cookie.expirationDate ? Math.floor(cookie.expirationDate) : 0;
    content += `${domain}\t${includeSubdomains}\t${cookie.path}\t${secure}\t${expiration}\t${cookie.name}\t${cookie.value}\n`;
  });

  return content;
}

function isAllowedDownloadUrl(url) {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    const allowedHosts = new Set([
      "music.youtube.com",
      "www.youtube.com",
      "youtube.com",
      "m.youtube.com",
      "youtu.be"
    ]);

    return ["http:", "https:"].includes(parsed.protocol) && allowedHosts.has(host);
  } catch {
    return false;
  }
}

function createTemporaryCookieFile(cookies) {
  if (!cookies.length) {
    return null;
  }

  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "ytmw-cookies-"));
  const file = path.join(directory, "cookies.txt");
  fs.writeFileSync(file, formatNetscapeCookies(cookies), { mode: 0o600 });

  return {
    file,
    cleanup() {
      fs.rmSync(directory, { force: true, recursive: true });
    }
  };
}

function resolveYtDlpPath() {
  const localPath = path.join(__dirname, "yt-dlp.exe");
  return fs.existsSync(localPath) ? localPath : "yt-dlp";
}

function buildYtDlpArgs({ cookieFile, isPlaylist, isPremium, url }) {
  const args = [
    url,
    "-f", "bestaudio",
    "-x",
    "--audio-format", "best",
    "--audio-quality", "0",
    "--embed-metadata",
    "--embed-thumbnail",
    "--no-mtime",
    "--force-ipv4"
  ];

  if (isPremium) {
    args.push("--js-runtimes", "node");
  }

  if (isPlaylist) {
    args.push("--playlist-end", "100");
    args.push("-o", path.join(downloadsDir, "%(playlist)s", "%(title)s - %(artist)s.%(ext)s"));
  } else {
    args.push("--no-playlist");
    args.push("-o", path.join(downloadsDir, "%(title)s - %(artist)s.%(ext)s"));
  }

  if (cookieFile) {
    args.push("--cookies", cookieFile);
  }

  return args;
}

app.post("/download", (req, res) => {
  const url = req.body.url;
  const isPlaylist = req.body.playlist === true;
  const isPremium = req.body.isPremium === true;
  const cookies = Array.isArray(req.body.cookies) ? req.body.cookies : [];
  let cookieBundle = null;

  if (!url) {
    return res.status(400).json({ error: "Missing url parameter" });
  }

  if (!isAllowedDownloadUrl(url)) {
    return res.status(400).json({ error: "Only YouTube URLs are allowed" });
  }

  try {
    cookieBundle = isPremium ? createTemporaryCookieFile(cookies) : null;
    const ytDlpArgs = buildYtDlpArgs({
      cookieFile: cookieBundle?.file,
      isPlaylist,
      isPremium,
      url
    });

    console.log(`[+] Starting ${isPlaylist ? "playlist " : ""}download${isPremium ? " with Premium cookies" : ""}: ${url}`);
    const child = spawn(resolveYtDlpPath(), ytDlpArgs, { windowsHide: true });
    let responseSent = false;

    child.stdout.on("data", (data) => process.stdout.write(data.toString()));
    child.stderr.on("data", (data) => process.stderr.write(data.toString()));

    child.on("error", (error) => {
      if (responseSent) {
        return;
      }
      responseSent = true;
      cookieBundle?.cleanup();
      console.error(`[x] Could not start yt-dlp: ${error.message}`);
      res.status(500).json({ error: "Could not start yt-dlp", message: error.message });
    });

    child.on("close", (code) => {
      if (responseSent) {
        return;
      }
      responseSent = true;
      cookieBundle?.cleanup();
      if (code === 0) {
        console.log("[+] Download completed successfully.");
        res.json({ success: true, message: "Downloaded successfully" });
        return;
      }

      console.error(`[x] yt-dlp exited with code ${code}`);
      res.status(500).json({ error: "Download failed", code });
    });
  } catch (error) {
    cookieBundle?.cleanup();
    res.status(500).json({ error: "Download setup failed", message: error.message });
  }
});

ensureDownloadsDir();
removeLegacyCookiesFile();

app.listen(PORT, () => {
  console.log("\n======================================================");
  console.log("YT Music Local Wrapper - Downloader running");
  console.log("======================================================");
  console.log(`Listening on: http://localhost:${PORT}`);
  console.log(`Downloads folder: ${downloadsDir}`);
  console.log("Keep this window open while using the extension.");
  console.log("yt-dlp and ffmpeg must be available in PATH.\n");
});
