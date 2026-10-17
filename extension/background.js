const MUSIC_URL = "https://music.youtube.com/";

const findMusicTabs = async () => chrome.tabs.query({ url: "https://music.youtube.com/*" });

const sendToMusicTab = async (message) => {
  const tabs = await findMusicTabs();
  const tabId = tabs[0]?.id;

  if (!tabId) {
    return { ok: false, error: "No YouTube Music tab found" };
  }

  try {
    return await chrome.tabs.sendMessage(tabId, message);
  } catch (error) {
    return { ok: false, error: error.message };
  }
};

const getStoredPlayerState = async () => {
  const stored = await chrome.storage.local.get("playerState");
  return stored.playerState || null;
};

const collectYouTubeCookies = async () => {
  const cookieMap = new Map();
  const addCookies = (list) => {
    if (Array.isArray(list)) {
      list.forEach((c) => {
        if (c?.name) {
          cookieMap.set(`${c.domain}:${c.path}:${c.name}`, c);
        }
      });
    }
  };

  try {
    const [domainCookies, musicCookies, ytCookies] = await Promise.all([
      chrome.cookies.getAll({ domain: ".youtube.com" }).catch(() => []),
      chrome.cookies.getAll({ url: "https://music.youtube.com" }).catch(() => []),
      chrome.cookies.getAll({ url: "https://www.youtube.com" }).catch(() => [])
    ]);
    addCookies(domainCookies);
    addCookies(musicCookies);
    addCookies(ytCookies);
  } catch (error) {
    console.warn("Could not retrieve cookies:", error);
  }

  return Array.from(cookieMap.values());
};

const handleDownload = async (message, sendResponse) => {
  const url = message.url;
  const isPlaylist = message.playlist === true;
  let isPremium = message.isPremium;

  if (isPremium === undefined || isPremium === null) {
    const stored = await chrome.storage.local.get("isPremium");
    isPremium = stored.isPremium !== false;
  }

  const cookies = isPremium ? await collectYouTubeCookies() : [];

  fetch("http://localhost:3000/download", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ cookies, isPremium, playlist: isPlaylist, url })
  })
    .then(async (res) => {
      const data = await res.json().catch(() => ({}));
      sendResponse({
        ok: res.ok,
        message: data.message || (res.ok ? "Descarga iniciada" : "Error en el servidor")
      });
    })
    .catch(() => {
      sendResponse({ ok: false, message: "No se pudo conectar al servidor local" });
    });
};

const handleRemoteState = async (sendResponse) => {
  const liveResponse = await sendToMusicTab({ type: "ytmw-get-state" });
  if (liveResponse?.state) {
    sendResponse({ ok: true, state: liveResponse.state });
    return;
  }

  sendResponse({ ok: false, state: await getStoredPlayerState() });
};

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "ytmw-download") {
    handleDownload(message, sendResponse);
    return true;
  }

  if (message?.type === "ytmw-download-status") {
    fetch("http://localhost:3000/status")
      .then((res) => res.json())
      .then((data) => sendResponse({ ok: true, data }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (message?.type === "ytmw-remote-get-state") {
    handleRemoteState(sendResponse);
    return true;
  }

  if (message?.type === "ytmw-remote-action") {
    sendToMusicTab({ action: message.action, type: "ytmw-action" }).then(sendResponse);
    return true;
  }

  if (message?.type === "ytmw-remote-seek") {
    sendToMusicTab({ ratio: message.ratio, type: "ytmw-seek" }).then(sendResponse);
    return true;
  }

  if (message?.type === "ytmw-remote-volume") {
    sendToMusicTab({ type: "ytmw-volume", volume: message.volume }).then(sendResponse);
    return true;
  }

  if (message?.type !== "ytmw-open-window") {
    return false;
  }

  chrome.windows.create({
    focused: true,
    height: 720,
    type: "popup",
    url: MUSIC_URL,
    width: 420
  }).then((window) => {
    sendResponse({ ok: true, windowId: window.id });
  }).catch((error) => {
    sendResponse({ ok: false, error: error.message });
  });

  return true;
});
