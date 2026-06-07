(() => {
  const namespace = globalThis.YTMW || {};
  const icons = namespace.icons;

  const getElements = () => ({
    art: document.querySelector(".now__art"),
    artist: document.querySelector(".now__artist"),
    duration: document.querySelector(".duration"),
    elapsed: document.querySelector(".elapsed"),
    play: document.querySelector("[data-action='play']"),
    premiumToggle: document.getElementById("premium-toggle"),
    progress: document.querySelector(".progress"),
    title: document.querySelector(".now__title"),
    volume: document.querySelector(".volume")
  });

  const setTemporaryHtml = (button, html, delay = 2000) => {
    const originalHtml = button.innerHTML;
    button.innerHTML = html;
    setTimeout(() => {
      button.innerHTML = originalHtml;
    }, delay);
  };

  const setupPremiumToggle = (toggle) => {
    if (!toggle) {
      return;
    }

    chrome.storage.local.get("isPremium", (data) => {
      toggle.checked = Boolean(data.isPremium);
    });
    toggle.addEventListener("change", (event) => {
      chrome.storage.local.set({ isPremium: event.target.checked });
    });
  };

  const handleShare = async (target, client) => {
    const tabs = await client.findMusicTabs();
    const stored = await chrome.storage.local.get("playerState");
    const data = stored.playerState || { artist: "", title: "YouTube Music" };
    const url = tabs[0]?.url || "https://music.youtube.com";
    const text = `Escuchando: ${data.title} - ${data.artist}\n${url}`;

    try {
      await navigator.clipboard.writeText(text);
      const button = target.closest("[data-action='share']");
      if (button) {
        setTemporaryHtml(button, `${icons.check(16, ' style="margin-right: 6px;"')} Copiado!`);
      }
    } catch (error) {
      console.error(error);
    }
  };

  const handleDownload = async (target, action, client) => {
    const button = target.closest(`[data-action='${action}']`);
    const stored = await chrome.storage.local.get("playerState");
    const tabs = await client.findMusicTabs();
    const url = stored.playerState?.url || tabs[0]?.url;

    if (!button || !url) {
      return;
    }

    const originalHtml = button.innerHTML;
    button.disabled = true;
    button.innerHTML = `${icons.spinner(18, ' style="margin-right: 6px;"')} Bajando...`;

    try {
      const premium = await chrome.storage.local.get("isPremium");
      const response = await chrome.runtime.sendMessage({
        isPremium: Boolean(premium.isPremium),
        playlist: action === "download-playlist",
        type: "ytmw-download",
        url
      });
      button.innerHTML = response?.ok
        ? `${icons.check(18, ' style="margin-right: 6px;"')} Listo!`
        : `${icons.close(18, ' style="margin-right: 6px;"')} Error`;
    } catch {
      button.innerHTML = `${icons.close(18, ' style="margin-right: 6px;"')} Error`;
    }

    setTimeout(() => {
      button.innerHTML = originalHtml;
      button.disabled = false;
    }, 3000);
  };

  const startPopup = () => {
    const elements = getElements();
    let seeking = false;
    const renderer = namespace.popupRenderer.createPopupRenderer(elements);
    const client = namespace.popupClient.createPopupClient({
      render: (state) => renderer.render(state, { seeking })
    });

    setupPremiumToggle(elements.premiumToggle);

    document.addEventListener("click", async (event) => {
      const target = event.target;
      if (!(target instanceof Element)) {
        return;
      }

      const action = target.closest("[data-action]")?.getAttribute("data-action");
      if (action === "share") {
        await handleShare(target, client);
        return;
      }

      if (action === "download" || action === "download-playlist") {
        await handleDownload(target, action, client);
        return;
      }

      if (action) {
        await client.sendToPlayer({ action, type: "ytmw-action" });
        await client.refresh();
      }

      const openMode = target.closest("[data-open]")?.getAttribute("data-open");
      if (openMode === "tab") {
        await client.openMusicTab();
      }

      if (openMode === "window") {
        chrome.runtime.sendMessage({ type: "ytmw-open-window" });
      }
    });

    elements.progress.addEventListener("input", () => {
      seeking = true;
    });

    elements.progress.addEventListener("change", async () => {
      await client.sendToPlayer({
        ratio: Number(elements.progress.value) / 1000,
        type: "ytmw-seek"
      });
      seeking = false;
      await client.refresh();
    });

    elements.volume.addEventListener("input", async () => {
      await client.sendToPlayer({
        type: "ytmw-volume",
        volume: Number(elements.volume.value)
      });
    });

    setInterval(client.refresh, 700);
    client.refresh();
  };

  namespace.popupActions = { startPopup };
  globalThis.YTMW = namespace;
})();
