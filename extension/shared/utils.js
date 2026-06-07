(() => {
  const namespace = globalThis.YTMW || {};

  const formatTime = (value) => {
    if (!Number.isFinite(value) || value < 0) {
      return "0:00";
    }

    const total = Math.floor(value);
    const minutes = Math.floor(total / 60);
    const seconds = String(total % 60).padStart(2, "0");
    return `${minutes}:${seconds}`;
  };

  const clamp = (value, min, max) => {
    const number = Number(value);
    if (!Number.isFinite(number)) {
      return min;
    }
    return Math.max(min, Math.min(max, number));
  };

  const throttle = (callback, wait) => {
    let timeoutId = null;
    let lastRun = 0;
    let nextArgs = null;

    return (...args) => {
      nextArgs = args;
      const now = Date.now();
      const remaining = wait - (now - lastRun);

      const run = () => {
        timeoutId = null;
        lastRun = Date.now();
        callback(...nextArgs);
        nextArgs = null;
      };

      if (remaining <= 0 || remaining > wait) {
        if (timeoutId) {
          clearTimeout(timeoutId);
          timeoutId = null;
        }
        run();
        return;
      }

      if (!timeoutId) {
        timeoutId = setTimeout(run, remaining);
      }
    };
  };

  namespace.utils = {
    clamp,
    formatTime,
    throttle
  };
  globalThis.YTMW = namespace;
})();
