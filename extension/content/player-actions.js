(() => {
  const namespace = globalThis.YTMW || {};
  const selectors = namespace.contentSelectors;
  const { clickFirst, getMedia } = namespace.playerReader;
  const bridge = namespace.extensionBridge;

  const createActionController = ({ getCompact, publishState, setCompact, setHidden, view }) => {
    const togglePlay = () => {
      const media = getMedia();

      if (!media) {
        clickFirst(selectors.play);
        return;
      }

      if (media.paused) {
        media.play().catch(() => clickFirst(selectors.play));
        return;
      }

      media.pause();
    };

    const handleDownload = (action) => {
      const restoreButton = view.setButtonBusy(action, "spinner");
      const downloadUrl = publishState().url || location.href;
      const isPlaylist = action === "download-playlist";

      bridge.getLocal("isPremium", (data) => {
        bridge.sendRuntime({
          isPremium: data.isPremium !== false,
          playlist: isPlaylist,
          type: "ytmw-download",
          url: downloadUrl
        }, (response) => {
          view.setButtonIcon(action, response?.ok ? "check" : "close");
          setTimeout(restoreButton, 3000);
        });
      });
    };

    const handleShare = () => {
      const metadata = publishState();
      const text = `Escuchando: ${metadata.title} - ${metadata.artist}\n${metadata.url || location.href}`;

      navigator.clipboard.writeText(text).then(() => {
        view.flashButton("share", "check");
      }).catch(console.error);
    };

    const doAction = (action) => {
      if (action === "play") {
        togglePlay();
      }

      if (action === "next") {
        clickFirst(selectors.next);
      }

      if (action === "prev") {
        clickFirst(selectors.prev);
      }

      if (action === "compact") {
        setCompact(!getCompact());
      }

      if (action === "hide") {
        setHidden(true);
      }

      if (action === "download" || action === "download-playlist") {
        handleDownload(action);
      }

      if (action === "share") {
        handleShare();
      }
    };

    return { doAction };
  };

  namespace.playerActions = { createActionController };
  globalThis.YTMW = namespace;
})();
