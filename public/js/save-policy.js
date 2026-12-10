// Debounced save scheduler shared by every archive mutation.
export function createSaveScheduler(save, delay = 1400) {
  if (typeof save !== 'function') throw new TypeError('save must be a function');
  let timer = null;

  return {
    schedule() {
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        try {
          const result = save();
          if (result && typeof result.catch === 'function') result.catch(() => {});
        } catch { /* Save errors are surfaced by the save callback. */ }
      }, delay);
    },
    cancel() {
      if (timer !== null) clearTimeout(timer);
      timer = null;
    },
  };
}
