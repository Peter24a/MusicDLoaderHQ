# YT Music Local Wrapper

This project is a personal Chrome extension accompanied by a local Node.js server. It provides a custom interface overlay on top of `music.youtube.com`, a remote control popup, and download capabilities directly to your local machine using `yt-dlp`.

## Features

- **Custom UI Overlay:** A responsive side widget that can appear on regular Chrome web pages.
- **Remote Control Popup:** Control the player from the extension icon, even if the tab is hidden.
- **Local Downloads:** Send a download request for the current song or the entire playlist directly to the local server.
- **Premium Support:** Syncs premium session cookies to download at the best quality.
- **Dedicated Window Mode:** Open YouTube Music in a standalone window.

## Project Structure

- `extension/` - Chrome extension source code.
- `server/` - Node.js local server to handle downloads via `yt-dlp`.

## Prerequisites

- Chrome or a Chromium-based browser
- Docker Desktop, if you use the Docker setup
- Node.js, `yt-dlp`, and `ffmpeg`, only if you use the manual setup

## Installation & Setup

### 1. Server

You can run the server either using Docker (recommended) or manually.

#### Option A: Docker (Recommended)
Run the following command in the project root:
```bash
docker compose up -d --build
```

The server will be available at `http://localhost:3000`, and downloads will be saved in your host `Downloads/YTMusic` folder.

By default Docker Compose uses `%USERPROFILE%/Downloads/YTMusic` on Windows or `$HOME/Downloads/YTMusic` on macOS/Linux. To choose a different folder, copy `.env.example` to `.env` and set `YTMW_DOWNLOADS_DIR`.

Useful Docker commands:
```bash
docker compose logs -f ytmw-server
docker compose down
```

#### Option B: Manual Setup
1. Navigate to the `server/` directory:
   ```bash
   cd server
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the server:
   ```bash
   npm start
   ```
   *The server listens on `http://localhost:3000` and saves downloads to `~/Downloads/YTMusic`.*

### 2. Extension

1. Open `chrome://extensions` in your browser.
2. Enable **Developer mode** in the top right.
3. Click **Load unpacked**.
4. Select the `extension/` folder from this repository.
5. Open [YouTube Music](https://music.youtube.com) and the custom UI will load automatically.

## Usage

### In the Browser
- **`M`**: Show or hide the side widget.
- **`Compact Mode`**: Switch to a smaller footprint.
- **`Share`**: Copy current track info to clipboard.
- **`Download`**: Send the current song or playlist to the local server for download.

The side widget is injected into normal `http` and `https` pages. Chrome blocks extensions from injecting into internal pages such as `chrome://extensions`.

### From the Extension Popup
- The popup acts as a remote control, showing track details, progress, and allowing play/pause/skip actions.
- Check the **Premium Mode** toggle if you want the server to use your current session cookies for premium audio quality.

## License

This project is open-source. See the `LICENSE` file for details.
