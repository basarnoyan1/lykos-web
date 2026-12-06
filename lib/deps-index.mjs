// Reuse the project-only dependency graph across interactive readers. A file-aware graph
// also depends on folder observations and is kept by its folder reader.
import { store$getVersion as getVersion } from "../boot.mjs";
import { isLive } from './record-index.mjs';
import { buildGraph, buildGraphAsync } from './deps-graph.mjs';

const live = new WeakMap();

export function dependencyIndex(s) {
  const previous = live.get(s);
  if (previous?.graph && isLive(s) && previous.version === getVersion()) return previous;
  const index = { graph: buildGraph(s), version: getVersion() };
  if (isLive(s)) live.set(s, index);
  return index;
}

/** The graph already built for this state and version, or null: a reader that must not build it on the spot (a row's press). */
export function cachedDependencies(s) {
  const previous = live.get(s);
  return previous?.graph && isLive(s) && previous.version === getVersion() ? previous : null;
}

/** Build the first interactive lookup in slices. A concurrent edit invalidates that build. */
export async function prepareDependencies(s) {
  if (!isLive(s)) return;
  const version = getVersion(), previous = live.get(s);
  if (previous?.version === version) return previous.ready;
  const index = { version };
  live.set(s, index);
  try {
    index.ready = buildGraphAsync(s).then(graph => {
      if (isLive(s) && version === getVersion() && live.get(s) === index) index.graph = graph;
    });
    await index.ready;
  } finally {
    delete index.ready;
    if (!index.graph && live.get(s) === index) live.delete(s);
  }
}
