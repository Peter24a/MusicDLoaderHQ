(() => {
  const namespace = globalThis.YTMW || {};
  const { formatTime } = namespace.utils;
  const icons = namespace.icons;

  const createOverlay = ({ compact, hidden, rootId }) => {
    const root = document.createElement("section");
    let lastTitle = "";

    root.id = rootId;
    root.className = ["ytmw", compact ? "ytmw--compact" : "", hidden ? "ytmw--hidden" : ""]
      .filter(Boolean)
      .join(" ");
    root.innerHTML = `
      <button class="ytmw__wake" type="button" title="Show player" aria-label="Show player">
        ${icons.wake(24)}
      </button>
      <div class="ytmw__shell">
        <img class="ytmw__art" alt="" />
        <div class="ytmw__meta">
          <div class="ytmw__title">YouTube Music</div>
          <div class="ytmw__artist">Ready</div>
        </div>
        <div class="ytmw__transport" aria-label="Playback controls">
          <button class="ytmw__btn" type="button" data-action="prev" title="Previous" aria-label="Previous">${icons.prev(24)}</button>
          <button class="ytmw__btn ytmw__btn--play" type="button" data-action="play" title="Play or pause" aria-label="Play or pause">${icons.play(24)}</button>
          <button class="ytmw__btn" type="button" data-action="next" title="Next" aria-label="Next">${icons.next(24)}</button>
        </div>
        <div class="ytmw__timeline">
          <span class="ytmw__time ytmw__elapsed">0:00</span>
          <input class="ytmw__range ytmw__progress" type="range" min="0" max="1000" value="0" aria-label="Seek" />
          <span class="ytmw__time ytmw__duration">0:00</span>
        </div>
        <div class="ytmw__right">
          <button class="ytmw__btn ytmw__btn--small" type="button" data-action="download" title="Descargar Cancion" aria-label="Descargar Cancion">${icons.download(20)}</button>
          <button class="ytmw__btn ytmw__btn--small" type="button" data-action="download-playlist" title="Descargar Playlist" aria-label="Descargar Playlist">${icons.list(20)}</button>
          <button class="ytmw__btn ytmw__btn--small" type="button" data-action="share" title="Copiar Info" aria-label="Copiar Info">${icons.copy(20)}</button>
          <input class="ytmw__range ytmw__volume" type="range" min="0" max="1" value="1" step="0.01" aria-label="Volume" />
          <button class="ytmw__btn ytmw__btn--small" type="button" data-action="compact" title="Compact mode" aria-label="Compact mode">${icons.window(20)}</button>
          <button class="ytmw__btn ytmw__btn--small" type="button" data-action="hide" title="Hide player" aria-label="Hide player">${icons.close(20)}</button>
        </div>
        <div class="ytmw__queue" style="display: none;">
          <span class="ytmw__queue_text">Descargando...</span>
        </div>
      </div>
    `;

    const elements = {
      art: root.querySelector(".ytmw__art"),
      artist: root.querySelector(".ytmw__artist"),
      duration: root.querySelector(".ytmw__duration"),
      elapsed: root.querySelector(".ytmw__elapsed"),
      playButton: root.querySelector("[data-action='play']"),
      progress: root.querySelector(".ytmw__progress"),
      queueBar: root.querySelector(".ytmw__queue"),
      queueText: root.querySelector(".ytmw__queue_text"),
      title: root.querySelector(".ytmw__title"),
      volume: root.querySelector(".ytmw__volume"),
      wake: root.querySelector(".ytmw__wake")
    };

    const updateArtwork = (src) => {
      if (src) {
        if (elements.art.src !== src) {
          elements.art.src = src;
        }
        elements.art.hidden = false;
        return;
      }

      elements.art.hidden = true;
      elements.art.removeAttribute("src");
    };

    const renderState = (playerState, options = {}) => {
      const data = playerState || {};
      if (data.title !== lastTitle) {
        lastTitle = data.title;
        elements.title.textContent = data.title || "YouTube Music";
      }

      elements.artist.textContent = data.artist || "Playing from music.youtube.com";
      elements.playButton.innerHTML = data.paused === false ? icons.pause(24) : icons.play(24);
      elements.elapsed.textContent = formatTime(data.currentTime);
      elements.duration.textContent = formatTime(data.duration);

      if (!options.seeking && Number.isFinite(data.duration) && data.duration > 0) {
        elements.progress.value = String(Math.round((data.currentTime / data.duration) * 1000));
      }

      if (Number.isFinite(data.volume)) {
        elements.volume.value = String(data.volume);
      }

      updateArtwork(data.art);
    };

    const setCompact = (value) => root.classList.toggle("ytmw--compact", value);
    const setHidden = (value) => root.classList.toggle("ytmw--hidden", value);

    const setButtonBusy = (action, iconName) => {
      const button = root.querySelector(`[data-action="${action}"]`);
      if (!button) {
        return () => {};
      }

      const original = button.innerHTML;
      button.disabled = true;
      button.innerHTML = icons[iconName](20);
      return () => {
        button.innerHTML = original;
        button.disabled = false;
      };
    };

    const flashButton = (action, iconName, delay = 2000) => {
      const button = root.querySelector(`[data-action="${action}"]`);
      if (!button) {
        return;
      }

      const original = button.innerHTML;
      button.innerHTML = icons[iconName](20);
      setTimeout(() => {
        button.innerHTML = original;
      }, delay);
    };

    const setButtonIcon = (action, iconName) => {
      const button = root.querySelector(`[data-action="${action}"]`);
      if (button) {
        button.innerHTML = icons[iconName](20);
      }
    };

    const setQueueStatus = (statusData) => {
      const active = statusData?.active;
      const queueList = statusData?.queue;

      if (!active && (!queueList || queueList.length === 0)) {
        if (elements.queueBar) elements.queueBar.style.display = "none";
        return;
      }

      if (elements.queueBar && elements.queueText) {
        elements.queueBar.style.display = "block";
        if (active) {
          const itemTotal = active.itemTotal || 1;
          const itemIndex = active.itemIndex || 1;
          const badge = itemTotal > 1 ? `[${itemIndex}/${itemTotal}] ` : "";
          const name = active.currentTrack || active.playlistTitle || "Descargando";
          const pct = active.overallPercent ? ` (${active.overallPercent}%)` : "";
          const eta = active.eta ? ` • ETA: ${active.eta}` : "";
          const qCount = queueList && queueList.length > 0 ? ` [+${queueList.length} en cola]` : "";
          elements.queueText.textContent = `📥 ${badge}${name}${pct}${eta}${qCount}`;
        } else if (queueList && queueList.length > 0) {
          elements.queueText.textContent = `⏳ En cola (${queueList.length}): ${queueList[0].playlistTitle || "Playlist"}`;
        }
      }
    };

    return {
      elements,
      flashButton,
      renderState,
      root,
      setButtonBusy,
      setButtonIcon,
      setCompact,
      setHidden,
      setQueueStatus
    };
  };

  namespace.overlayView = { createOverlay };
  globalThis.YTMW = namespace;
})();
