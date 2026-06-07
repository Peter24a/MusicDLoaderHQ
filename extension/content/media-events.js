(() => {
  const namespace = globalThis.YTMW || {};
  const events = ["play", "pause", "timeupdate", "durationchange", "volumechange", "loadedmetadata"];

  const startMediaWatcher = ({ getMedia, update }) => {
    let media = null;
    let timerId = null;

    const onMediaEvent = () => update();

    const detach = () => {
      if (!media) {
        return;
      }
      events.forEach((eventName) => media.removeEventListener(eventName, onMediaEvent));
      media = null;
    };

    const sync = () => {
      const nextMedia = getMedia();
      if (nextMedia === media) {
        return;
      }

      detach();
      media = nextMedia;
      if (media) {
        events.forEach((eventName) => media.addEventListener(eventName, onMediaEvent));
      }
    };

    timerId = setInterval(() => {
      sync();
      update();
    }, 1000);
    sync();

    return {
      stop() {
        detach();
        if (timerId) {
          clearInterval(timerId);
          timerId = null;
        }
      }
    };
  };

  namespace.mediaEvents = { startMediaWatcher };
  globalThis.YTMW = namespace;
})();
