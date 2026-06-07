(() => {
  const namespace = globalThis.YTMW || {};
  const { throttle } = namespace.utils;
  const state = {
    cleanup: null,
    extensionAlive: true
  };

  const hasExtensionContext = () => {
    return state.extensionAlive && Boolean(globalThis.chrome?.runtime?.id);
  };

  const markExtensionInvalid = (error) => {
    const message = error?.message || String(error || "");
    const invalid = message.includes("Extension context invalidated") || !globalThis.chrome?.runtime?.id;

    if (invalid) {
      state.extensionAlive = false;
      state.cleanup?.();
      return true;
    }

    return false;
  };

  const setCleanup = (cleanup) => {
    state.cleanup = cleanup;
  };

  const storeNow = (playerState) => {
    if (!hasExtensionContext()) {
      return;
    }

    try {
      chrome.storage.local.set({ playerState }, () => {
        try {
          const error = chrome.runtime.lastError;
          if (error) {
            markExtensionInvalid(error);
          }
        } catch (error) {
          markExtensionInvalid(error);
        }
      });
    } catch (error) {
      markExtensionInvalid(error);
    }
  };

  const getLocal = (keys, callback) => {
    if (!hasExtensionContext()) {
      callback({});
      return;
    }

    try {
      chrome.storage.local.get(keys, (data) => callback(data || {}));
    } catch (error) {
      if (!markExtensionInvalid(error)) {
        callback({});
      }
    }
  };

  const sendRuntime = (message, callback) => {
    if (!hasExtensionContext()) {
      callback?.({ ok: false, error: "Extension context unavailable" });
      return;
    }

    try {
      chrome.runtime.sendMessage(message, callback);
    } catch (error) {
      if (!markExtensionInvalid(error)) {
        callback?.({ ok: false, error: error.message });
      }
    }
  };

  namespace.extensionBridge = {
    getLocal,
    hasExtensionContext,
    markExtensionInvalid,
    sendRuntime,
    setCleanup,
    storePlayerState: throttle(storeNow, 2000)
  };
  globalThis.YTMW = namespace;
})();
