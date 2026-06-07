(() => {
  const namespace = globalThis.YTMW || {};
  const MUSIC_URL = "https://music.youtube.com/";

  const createPopupClient = ({ render }) => {
    let activeTabId = null;
    let refreshing = false;

    const findMusicTabs = async () => chrome.tabs.query({ url: "https://music.youtube.com/*" });

    const sendToPlayer = async (message) => {
      if (!activeTabId) {
        const tabs = await findMusicTabs();
        activeTabId = tabs[0]?.id || null;
      }

      if (!activeTabId) {
        return { ok: false };
      }

      try {
        return await chrome.tabs.sendMessage(activeTabId, message);
      } catch {
        activeTabId = null;
        return { ok: false };
      }
    };

    const refresh = async () => {
      if (refreshing) {
        return;
      }

      refreshing = true;
      try {
        const tabs = await findMusicTabs();
        activeTabId = tabs[0]?.id || null;

        if (!activeTabId) {
          const stored = await chrome.storage.local.get("playerState");
          render(stored.playerState);
          return;
        }

        const response = await sendToPlayer({ type: "ytmw-get-state" });
        render(response?.state);
      } finally {
        refreshing = false;
      }
    };

    const openMusicTab = async () => {
      const tabs = await findMusicTabs();
      if (tabs[0]?.id) {
        await chrome.tabs.update(tabs[0].id, { active: true });
        if (tabs[0].windowId) {
          await chrome.windows.update(tabs[0].windowId, { focused: true });
        }
        return;
      }

      await chrome.tabs.create({ url: MUSIC_URL });
    };

    return {
      findMusicTabs,
      openMusicTab,
      refresh,
      sendToPlayer
    };
  };

  namespace.popupClient = { createPopupClient };
  globalThis.YTMW = namespace;
})();
