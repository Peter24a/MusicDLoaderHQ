(() => {
  const ROOT_ID = "ytmw-root";
  const COMPACT_KEY = "ytmw_compact";
  const HIDDEN_KEY = "ytmw_hidden";
  const IS_PLAYER_HOST = location.hostname === "music.youtube.com";

  if (document.getElementById(ROOT_ID)) {
    return;
  }

  const namespace = globalThis.YTMW;
  const state = {
    compact: localStorage.getItem(COMPACT_KEY) === "1",
    hidden: localStorage.getItem(HIDDEN_KEY) === "1",
    seeking: false,
    snapshot: {}
  };

  const view = namespace.overlayView.createOverlay({
    compact: state.compact,
    hidden: state.hidden,
    rootId: ROOT_ID
  });
  let mediaWatcher = null;

  document.documentElement.appendChild(view.root);

  const setCompact = (compact) => {
    state.compact = compact;
    view.setCompact(compact);
    localStorage.setItem(COMPACT_KEY, compact ? "1" : "0");
  };

  const setHidden = (hidden) => {
    state.hidden = hidden;
    view.setHidden(hidden);
    localStorage.setItem(HIDDEN_KEY, hidden ? "1" : "0");
  };

  const publishState = () => {
    state.snapshot = namespace.playerReader.getPlayerState();
    namespace.extensionBridge.storePlayerState(state.snapshot);
    return state.snapshot;
  };

  const update = () => {
    if (IS_PLAYER_HOST) {
      view.renderState(publishState(), { seeking: state.seeking });
      return;
    }

    namespace.extensionBridge.sendRuntime({ type: "ytmw-remote-get-state" }, (response) => {
      state.snapshot = response?.state || state.snapshot;
      view.renderState(state.snapshot, { seeking: state.seeking });
    });
  };

  const localController = namespace.playerActions.createActionController({
    getCompact: () => state.compact,
    publishState,
    setCompact,
    setHidden,
    view
  });
  const remoteController = namespace.remoteActions.createRemoteController({
    getCompact: () => state.compact,
    getSnapshot: () => state.snapshot,
    refresh: update,
    setCompact,
    setHidden,
    view
  });
  const doAction = IS_PLAYER_HOST ? localController.doAction : remoteController.doAction;

  namespace.extensionBridge.setCleanup(() => {
    mediaWatcher?.stop();
    view.root.remove();
  });

  view.root.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof Element)) {
      return;
    }

    if (target.closest(".ytmw__wake")) {
      setHidden(false);
      return;
    }

    const action = target.closest("[data-action]")?.getAttribute("data-action");
    if (action) {
      doAction(action);
    }
  });

  view.elements.progress.addEventListener("input", () => {
    state.seeking = true;
  });

  view.elements.progress.addEventListener("change", () => {
    if (IS_PLAYER_HOST) {
      const media = namespace.playerReader.getMedia();
      if (media && Number.isFinite(media.duration) && media.duration > 0) {
        media.currentTime = (Number(view.elements.progress.value) / 1000) * media.duration;
      }
    } else {
      namespace.extensionBridge.sendRuntime({
        ratio: Number(view.elements.progress.value) / 1000,
        type: "ytmw-remote-seek"
      });
    }
    state.seeking = false;
    update();
  });

  view.elements.volume.addEventListener("input", () => {
    if (IS_PLAYER_HOST) {
      const media = namespace.playerReader.getMedia();
      if (media) {
        media.volume = Number(view.elements.volume.value);
        media.muted = media.volume === 0;
      }
      return;
    }

    namespace.extensionBridge.sendRuntime({
      type: "ytmw-remote-volume",
      volume: Number(view.elements.volume.value)
    });
  });

  document.addEventListener("keydown", (event) => {
    const active = document.activeElement;
    const isTyping = active instanceof HTMLInputElement ||
      active instanceof HTMLTextAreaElement ||
      active?.isContentEditable;

    if (isTyping || event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }

    if (event.key.toLowerCase() === "m") {
      setHidden(!state.hidden);
    }
  });

  if (IS_PLAYER_HOST) {
    namespace.contentMessaging.registerContentMessages({ doAction, publishState });
    mediaWatcher = namespace.mediaEvents.startMediaWatcher({
      getMedia: namespace.playerReader.getMedia,
      update
    });
  } else {
    mediaWatcher = { stop: () => clearInterval(state.remoteTimer) };
    state.remoteTimer = setInterval(update, 1000);
  }

  const checkDownloadProgress = () => {
    namespace.extensionBridge.sendRuntime({ type: "ytmw-download-status" }, (res) => {
      if (res?.ok && res.data) {
        view.setQueueStatus(res.data);
      }
    });
  };
  setInterval(checkDownloadProgress, 1200);
  checkDownloadProgress();

  update();
})();
