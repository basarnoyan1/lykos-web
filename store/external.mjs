/** Coalesce notices arriving during a read into one final check. A completed edit takes precedence over progress-only notices. */
export function queueReload(read) {
  let pending, running;
  return ifClean => {
    pending = pending === undefined ? ifClean : pending && ifClean;
    running ??= Promise.resolve().then(async () => {
      try {
        while (pending !== undefined) {
          const cleanOnly = pending;
          pending = undefined;
          await read(cleanOnly);
        }
      } finally { running = null; }
    });
    return running;
  };
}
