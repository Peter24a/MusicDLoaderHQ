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

const queue = [];
let currentJob = null;
const history = [];

const allowCorsOrigin = (origin, callback) => {
  const allowed = isAllowedCorsOrigin(origin);
  callback(null, allowed);
};

app.use(cors({ origin: allowCorsOrigin }));
app.use(express.json({ limit: "5mb" }));

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    downloadsDir,
    activeDownloads: currentJob ? 1 : 0,
    queueLength: queue.length,
    uptime: Math.floor(process.uptime())
  });
});

app.get("/status", (_req, res) => {
  res.json({
    active: currentJob ? currentJob.toJSON() : null,
    queue: queue.map((j) => j.toJSON()),
    queueLength: queue.length,
    history: history.slice(0, 5)
  });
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
    "-f", "bestaudio/best",
    "-S", "abr,asr",
    "-N", "8",
    "--buffer-size", "16M",
    "-x",
    "--audio-format", "best",
    "--audio-quality", "0",
    "--postprocessor-args", "ffmpeg:-threads 0",
    "--embed-metadata",
    "--embed-thumbnail",
    "--no-mtime",
    "--force-ipv4",
    "--js-runtimes", "node"
  ];

  if (isPlaylist) {
    args.push("--playlist-end", "100");
    args.push("-o", path.join(downloadsDir, "%(playlist)s", "%(title)s - %(artist,creator,uploader)s.%(ext)s"));
  } else {
    args.push("--no-playlist");
    args.push("-o", path.join(downloadsDir, "%(title)s - %(artist,creator,uploader)s.%(ext)s"));
  }

  if (cookieFile) {
    args.push("--cookies", cookieFile);
  }

  return args;
}

class DownloadJob {
  constructor({ url, isPlaylist, isPremium, cookies }) {
    this.id = `job_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    this.url = url;
    this.isPlaylist = Boolean(isPlaylist);
    this.isPremium = Boolean(isPremium);
    this.cookies = cookies || [];
    this.playlistTitle = this.isPlaylist ? "Playlist" : "Canción";
    this.currentTrack = "";
    this.status = "queued";
    this.itemIndex = 0;
    this.itemTotal = this.isPlaylist ? 0 : 1;
    this.trackPercent = 0;
    this.overallPercent = 0;
    this.speed = "";
    this.eta = "";
    this.fileSize = "";
    this.addedAt = Date.now();
    this.startedAt = null;
    this.completedAt = null;
    this.error = null;
    this.process = null;
  }

  toJSON() {
    return {
      id: this.id,
      url: this.url,
      isPlaylist: this.isPlaylist,
      isPremium: this.isPremium,
      playlistTitle: this.playlistTitle,
      currentTrack: this.currentTrack,
      status: this.status,
      itemIndex: this.itemIndex,
      itemTotal: this.itemTotal,
      remainingItems: Math.max(0, this.itemTotal - this.itemIndex),
      trackPercent: this.trackPercent,
      overallPercent: this.overallPercent,
      speed: this.speed,
      eta: this.eta,
      fileSize: this.fileSize,
      addedAt: this.addedAt,
      startedAt: this.startedAt,
      completedAt: this.completedAt,
      error: this.error
    };
  }
}

function startWorker() {
  if (currentJob || queue.length === 0) {
    return;
  }

  currentJob = queue.shift();
  currentJob.status = "downloading";
  currentJob.startedAt = Date.now();
  currentJob.itemIndex = currentJob.isPlaylist ? 0 : 1;
  currentJob.itemTotal = currentJob.isPlaylist ? 0 : 1;

  console.log(`\n[+] [Cola] Iniciando descarga ${currentJob.id} (${currentJob.isPlaylist ? "Playlist" : "Canción"}): ${currentJob.url}${currentJob.isPremium ? " (Premium)" : ""}`);

  let cookieBundle = null;
  try {
    cookieBundle = currentJob.isPremium ? createTemporaryCookieFile(currentJob.cookies) : null;
    const ytDlpArgs = buildYtDlpArgs({
      cookieFile: cookieBundle?.file,
      isPlaylist: currentJob.isPlaylist,
      isPremium: currentJob.isPremium,
      url: currentJob.url
    });

    const child = spawn(resolveYtDlpPath(), ytDlpArgs, { windowsHide: true });
    currentJob.process = child;

    const parseOutput = (data) => {
      const text = data.toString();
      process.stdout.write(text);

      const playlistMatch = text.match(/Downloading playlist:\s*(.+)/i);
      if (playlistMatch) {
        currentJob.playlistTitle = playlistMatch[1].trim();
      }

      const itemMatch = text.match(/Downloading item\s+(\d+)\s+of\s+(\d+)/i);
      if (itemMatch) {
        currentJob.itemIndex = parseInt(itemMatch[1], 10);
        currentJob.itemTotal = parseInt(itemMatch[2], 10);
        currentJob.trackPercent = 0;
      }

      const destMatch = text.match(/Destination:\s*.*?([^/\\]+)\.(?:webm|m4a|mp3|opus|webp)/i);
      if (destMatch) {
        currentJob.currentTrack = destMatch[1].trim();
      }

      const progMatch = text.match(/\[download\]\s+([\d\.]+)%\s+of\s+([^\s]+)\s+at\s+([^\s]+)\s+ETA\s+([^\s]+)/i);
      if (progMatch) {
        currentJob.trackPercent = parseFloat(progMatch[1]);
        currentJob.fileSize = progMatch[2];
        currentJob.speed = progMatch[3];
        currentJob.eta = progMatch[4];

        if (currentJob.itemTotal > 0) {
          const completedTracks = Math.max(0, currentJob.itemIndex - 1);
          const currentProgress = currentJob.trackPercent / 100;
          currentJob.overallPercent = Math.min(100, Math.round(((completedTracks + currentProgress) / currentJob.itemTotal) * 100));
        } else {
          currentJob.overallPercent = Math.round(currentJob.trackPercent);
        }
      }
    };

    child.stdout.on("data", parseOutput);
    child.stderr.on("data", (data) => process.stderr.write(data.toString()));

    const finish = (error = null) => {
      cookieBundle?.cleanup();
      currentJob.completedAt = Date.now();
      currentJob.process = null;

      if (error) {
        currentJob.status = "error";
        currentJob.error = error;
        console.error(`[x] [Cola] Falló descarga ${currentJob.id}: ${error}`);
      } else {
        currentJob.status = "completed";
        currentJob.overallPercent = 100;
        currentJob.trackPercent = 100;
        console.log(`[+] [Cola] Descarga ${currentJob.id} completada exitosamente.`);
      }

      history.unshift(currentJob.toJSON());
      if (history.length > 20) {
        history.pop();
      }

      currentJob = null;
      setTimeout(startWorker, 1000);
    };

    child.on("error", (err) => finish(err.message));
    child.on("close", (code) => finish(code === 0 ? null : `Código de salida ${code}`));
  } catch (err) {
    cookieBundle?.cleanup();
    currentJob.status = "error";
    currentJob.error = err.message;
    history.unshift(currentJob.toJSON());
    currentJob = null;
    setTimeout(startWorker, 1000);
  }
}

app.post("/download", (req, res) => {
  const url = req.body.url;
  const isPlaylist = req.body.playlist === true;
  const isPremium = req.body.isPremium === true;
  const cookies = Array.isArray(req.body.cookies) ? req.body.cookies : [];

  if (!url) {
    return res.status(400).json({ error: "Missing url parameter" });
  }

  if (!isAllowedDownloadUrl(url)) {
    return res.status(400).json({ error: "Only YouTube URLs are allowed" });
  }

  const job = new DownloadJob({
    url,
    isPlaylist,
    isPremium,
    cookies
  });

  queue.push(job);
  const queuePos = currentJob ? queue.length : 0;
  console.log(`[+] Encolado ${job.id} (${isPlaylist ? "Playlist" : "Canción"}). En cola: ${queue.length}`);

  startWorker();

  res.json({
    success: true,
    jobId: job.id,
    status: currentJob?.id === job.id ? "downloading" : "queued",
    queuePosition: queuePos,
    message: queuePos === 0 ? "Descarga iniciada" : `En cola (Posición #${queuePos})`
  });
});

ensureDownloadsDir();
removeLegacyCookiesFile();

app.use((err, _req, res, _next) => {
  console.error(`[x] Server error: ${err.message}`);
  res.status(500).json({ error: "Internal server error", message: err.message });
});

app.listen(PORT, () => {
  console.log("\n======================================================");
  console.log("YT Music Local Wrapper - Downloader running");
  console.log("======================================================");
  console.log(`Listening on: http://localhost:${PORT}`);
  console.log(`Downloads folder: ${downloadsDir}`);
  console.log("Keep this window open while using the extension.");
  console.log("yt-dlp and ffmpeg must be available in PATH.\n");
});
