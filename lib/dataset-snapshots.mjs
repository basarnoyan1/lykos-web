// Preserve the input rows in the same project update as the kept result.
export function preserveAnalysisSource(s, d) {
  if (!d?.transient || (s.datasets || []).some(x => x.id === d.id)) return;
  const { transient, ...data } = d;
  s.datasets = [...(s.datasets || []), structuredClone(data)];
}
