(() => {
  const namespace = globalThis.YTMW || {};
  const { clamp } = namespace.utils;
  const { getMedia } = namespace.playerReader;
  const bridge = namespace.extensionBridge;

  const registerContentMessages = ({ doAction, publishState }) => {
    if (!bridge.hasExtensionContext()) {
      return;
    }

    try {
      chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
        if (message?.type === "ytmw-get-state") {
          sendResponse({ ok: true, state: publishState() });
          return false;
        }

        if (message?.type === "ytmw-action") {
          doAction(message.action);
          setTimeout(() => sendResponse({ ok: true, state: publishState() }), 80);
          return true;
        }

        if (message?.type === "ytmw-seek") {
          const media = getMedia();
          const ratio = clamp(message.ratio, 0, 1);
          if (media && Number.isFinite(media.duration) && media.duration > 0) {
            media.currentTime = ratio * media.duration;
          }
          sendResponse({ ok: true, state: publishState() });
          return false;
        }

        if (message?.type === "ytmw-volume") {
          const media = getMedia();
          const nextVolume = clamp(message.volume, 0, 1);
          if (media) {
            media.volume = nextVolume;
            media.muted = nextVolume === 0;
          }
          sendResponse({ ok: true, state: publishState() });
          return false;
        }

        return false;
      });
    } catch (error) {
      bridge.markExtensionInvalid(error);
    }
  };

  namespace.contentMessaging = { registerContentMessages };
  globalThis.YTMW = namespace;
})();
