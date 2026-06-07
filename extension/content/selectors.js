(() => {
  const namespace = globalThis.YTMW || {};

  namespace.contentSelectors = {
    art: [
      "ytmusic-player-bar img.image",
      "ytmusic-player-bar .thumbnail-image-wrapper img",
      "ytmusic-player-bar img",
      "img.ytmusic-player-bar"
    ],
    artist: [
      "ytmusic-player-bar .byline",
      "ytmusic-player-bar yt-formatted-string.byline",
      ".ytmusic-player-bar .byline"
    ],
    next: [
      "ytmusic-player-bar .next-button",
      "ytmusic-player-bar [aria-label='Next']",
      "ytmusic-player-bar [aria-label='Siguiente']"
    ],
    play: [
      "ytmusic-player-bar #play-pause-button",
      "ytmusic-player-bar .play-pause-button",
      "[aria-label='Play']",
      "[aria-label='Reproducir']"
    ],
    prev: [
      "ytmusic-player-bar .previous-button",
      "ytmusic-player-bar [aria-label='Previous']",
      "ytmusic-player-bar [aria-label='Anterior']"
    ],
    title: [
      "ytmusic-player-bar .title",
      "ytmusic-player-bar yt-formatted-string.title a",
      ".ytmusic-player-bar .title"
    ],
    watchLink: 'ytmusic-player-bar a[href*="watch?v="]'
  };

  globalThis.YTMW = namespace;
})();
