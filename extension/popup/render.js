(() => {
  const namespace = globalThis.YTMW || {};
  const { formatTime } = namespace.utils;
  const icons = namespace.icons;

  const createPopupRenderer = (elements) => {
    const render = (playerState, options = {}) => {
      const data = playerState || {};
      const hasPlayer = Boolean(playerState);

      elements.title.textContent = data.title || "YouTube Music";
      elements.artist.textContent = data.artist || "No active player";
      elements.play.innerHTML = data.paused === false ? icons.pause(24) : icons.play(24);
      elements.elapsed.textContent = formatTime(data.currentTime);
      elements.duration.textContent = formatTime(data.duration);

      if (!options.seeking && Number.isFinite(data.duration) && data.duration > 0) {
        elements.progress.value = String(Math.round((data.currentTime / data.duration) * 1000));
      }

      if (Number.isFinite(data.volume)) {
        elements.volume.value = String(data.volume);
      }

      if (data.art) {
        elements.art.src = data.art;
      } else {
        elements.art.removeAttribute("src");
      }

      document.body.classList.toggle("is-offline", !hasPlayer);
    };

    return { render };
  };

  namespace.popupRenderer = { createPopupRenderer };
  globalThis.YTMW = namespace;
})();
