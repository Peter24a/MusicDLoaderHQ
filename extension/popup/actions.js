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
      toggle.checked = data.isPremium !== false;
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
        isPremium: premium.isPremium !== false,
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

    const updateDownloadStatus = () => {
      chrome.runtime.sendMessage({ type: "ytmw-download-status" }, (res) => {
        const container = document.getElementById("download-status");
        if (!container) return;

        const active = res?.ok ? res.data?.active : null;
        const queueList = res?.ok ? res.data?.queue : [];

        if (!active && (!queueList || queueList.length === 0)) {
          container.style.display = "none";
          return;
        }

        container.style.display = "block";

        if (active) {
          const titleEl = document.getElementById("ds-title");
          const badgeEl = document.getElementById("ds-badge");
          const trackEl = document.getElementById("ds-track");
          const fillEl = document.getElementById("ds-bar-fill");
          const percentEl = document.getElementById("ds-percent");
          const etaEl = document.getElementById("ds-eta");

          if (titleEl) titleEl.textContent = active.playlistTitle || "Descargando...";
          if (badgeEl) {
            badgeEl.textContent = active.itemTotal > 1
              ? `${active.itemIndex}/${active.itemTotal}`
              : `${active.overallPercent}%`;
          }
          if (trackEl) trackEl.textContent = active.currentTrack || "Procesando audio...";
          if (fillEl) fillEl.style.width = `${active.overallPercent || 0}%`;
          if (percentEl) {
            const remainingTxt = active.itemTotal > 1 ? ` (${active.remainingItems} restantes)` : "";
            percentEl.textContent = `${active.overallPercent || 0}%${remainingTxt}`;
          }
          if (etaEl) {
            const speedTxt = active.speed ? ` • ${active.speed}` : "";
            etaEl.textContent = active.eta ? `ETA: ${active.eta}${speedTxt}` : "Descargando...";
          }
        }

        const queueEl = document.getElementById("ds-queue");
        if (queueEl) {
          if (queueList && queueList.length > 0) {
            queueEl.style.display = "block";
            queueEl.textContent = `📋 En cola (${queueList.length}): ${queueList.map((q) => q.playlistTitle || "Playlist").join(", ")}`;
          } else {
            queueEl.style.display = "none";
          }
        }
      });
    };

    setInterval(client.refresh, 700);
    setInterval(updateDownloadStatus, 1000);
    client.refresh();
    updateDownloadStatus();
  };

  namespace.popupActions = { startPopup };
  globalThis.YTMW = namespace;
})();
