(() => {
  const namespace = globalThis.YTMW || {};
  const selectors = namespace.contentSelectors;

  const getMedia = () => document.querySelector("video, audio");

  const clickFirst = (selectorList) => {
    for (const selector of selectorList) {
      const element = document.querySelector(selector);
      if (element instanceof HTMLElement && !element.disabled) {
        element.click();
        return true;
      }
    }
    return false;
  };

  const readText = (selectorList) => {
    for (const selector of selectorList) {
      const text = document.querySelector(selector)?.textContent?.trim();
      if (text) {
        return text;
      }
    }
    return "";
  };

  const readImage = () => {
    for (const selector of selectors.art) {
      const image = document.querySelector(selector);
      const src = image?.currentSrc || image?.src;
      if (src) {
        return src;
      }
    }

    const artwork = navigator.mediaSession?.metadata?.artwork;
    return artwork?.[artwork.length - 1]?.src || "";
  };

  const readUrl = () => {
    if (location.href.includes("watch?v=")) {
      return location.href;
    }

    const watchLink = document.querySelector(selectors.watchLink);
    return watchLink?.href || location.href;
  };

  const readMetadata = () => {
    const mediaMetadata = navigator.mediaSession?.metadata;
    const nextTitle = readText(selectors.title) || mediaMetadata?.title || "YouTube Music";
    const nextArtist = readText(selectors.artist) || mediaMetadata?.artist || mediaMetadata?.album || "";

    return {
      art: readImage(),
      artist: nextArtist || "Playing from music.youtube.com",
      title: nextTitle,
      url: readUrl()
    };
  };

  const getPlayerState = () => {
    const media = getMedia();

    return {
      ...readMetadata(),
      currentTime: media ? media.currentTime : 0,
      duration: media ? media.duration : 0,
      paused: media ? media.paused : true,
      volume: media ? media.volume : 1
    };
  };

  namespace.playerReader = {
    clickFirst,
    getMedia,
    getPlayerState
  };
  globalThis.YTMW = namespace;
})();
