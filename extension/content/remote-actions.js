(() => {
  const namespace = globalThis.YTMW || {};
  const bridge = namespace.extensionBridge;

  const createRemoteController = ({ getCompact, getSnapshot, refresh, setCompact, setHidden, view }) => {
    const sendRemote = (message, callback) => {
      bridge.sendRuntime(message, (response) => {
        callback?.(response);
        refresh();
      });
    };

    const handleDownload = (action) => {
      const snapshot = getSnapshot();
      const restoreButton = view.setButtonBusy(action, "spinner");

      if (!snapshot?.url) {
        view.setButtonIcon(action, "close");
        setTimeout(restoreButton, 2000);
        return;
      }

      bridge.getLocal("isPremium", (data) => {
        bridge.sendRuntime({
          isPremium: data.isPremium !== false,
          playlist: action === "download-playlist",
          type: "ytmw-download",
          url: snapshot.url
        }, (response) => {
          view.setButtonIcon(action, response?.ok ? "check" : "close");
          setTimeout(restoreButton, 3000);
        });
      });
    };

    const handleShare = () => {
      const snapshot = getSnapshot();
      const title = snapshot?.title || "YouTube Music";
      const artist = snapshot?.artist || "";
      const text = `Escuchando: ${title} - ${artist}\n${snapshot?.url || "https://music.youtube.com"}`;

      navigator.clipboard.writeText(text).then(() => {
        view.flashButton("share", "check");
      }).catch(console.error);
    };

    const doAction = (action) => {
      if (["play", "next", "prev"].includes(action)) {
        sendRemote({ action, type: "ytmw-remote-action" });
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

  namespace.remoteActions = { createRemoteController };
  globalThis.YTMW = namespace;
})();
