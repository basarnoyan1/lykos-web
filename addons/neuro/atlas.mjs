// Schematic plates for neuro/targets.mjs, drawn for this addon as plain vectors (the owner, 22 Nov 2026: "i just want a visualization
// not a very realistic one with rugged border"): each structure is a smooth region of its own with a firm outline, so a target is a
// filled nucleus. Four plates: the nuclei of the thalamus (left thalamus from its lateral side, anterior to the left), a coronal section
// through the subthalamic nucleus, a coronal section through the striatum in front of the anterior commissure (both radiological: the
// patient's right on the viewer's left) and the medial surface (anterior to the left). Schematic and not to scale. Regions are painted
// in order inside a plate's outline, a later one over an earlier one, so neighbours share one boundary exactly. A region: { id, d } a
// path, { id, e: [cx, cy, rx, ry, rotation] } an ellipse, { id, band: d, w } a tract drawn as a band; k: 'g' grey matter, 'w' white
// matter, 'c' cerebrospinal fluid, 'p' off the plate's plane and drawn in projection (dashed until it is a target). No imports.

const R = (id, k, d, at, label) => ({ id, k, d, at, label });
const E = (id, k, e, at, label) => ({ id, k, e, at, label });
const B = (id, k, band, w, at, label) => ({ id, k, band, w, at, label });

// part of a cubic (p0, c1, c2, p3 as [x, y]) from t0 to t1, as a path
function part([p0, c1, c2, p3], t0, t1) {
  const at = t => { const u = 1 - t; return [0, 1].map(i => u * u * u * p0[i] + 3 * u * u * t * c1[i] + 3 * u * t * t * c2[i] + t * t * t * p3[i]); };
  const d = t => { const u = 1 - t; return [0, 1].map(i => 3 * u * u * (c1[i] - p0[i]) + 6 * u * t * (c2[i] - c1[i]) + 3 * t * t * (p3[i] - c2[i])); };
  const a = at(t0), b = at(t1), da = d(t0), db = d(t1), k = (t1 - t0) / 3, f = v => v.map(n => +n.toFixed(2)).join(' ');
  return `M ${f(a)} C ${f([a[0] + k * da[0], a[1] + k * da[1]])} ${f([b[0] - k * db[0], b[1] - k * db[1]])} ${f(b)}`;
}
// the pial edge of one hemisphere in a coronal section (the viewer's left half; midline x = 180) and the same closed for clipping
const HEMI_EDGE = 'M 176 96 L 176 30 C 150 16 84 18 52 52 C 28 78 22 112 34 134 C 50 132 66 126 80 114 C 74 126 74 142 82 156 C 68 152 50 152 36 162 C 24 178 28 208 54 222 C 84 234 116 226 130 212 C 136 204 140 196 139 187';
const HEMI = `${HEMI_EDGE} L 150 166 L 180 166 L 180 96 Z`;
const CONVEX = [[176, 30], [150, 16], [84, 18], [52, 52]];
const RIB_INS = { id: 'ins', d: 'M 80 114 C 74 126 74 142 82 156' };
const FRONTAL_EDGE = 'M 176 96 L 176 30 C 150 16 84 18 52 52 C 28 78 22 112 34 134 C 50 132 66 126 80 114 C 74 126 74 142 82 156 C 96 170 122 180 150 181 C 164 181 174 177 176 168 L 176 124';
const FRONTAL = `${FRONTAL_EDGE} L 180 124 L 180 96 Z`;
const TPOLE = 'M 36 164 C 24 180 28 208 54 222 C 82 234 110 226 122 208 C 130 194 118 178 98 170 C 76 162 52 156 36 164 Z';
const CALLOSUM = R('cc', 'w', 'M 112 98 C 138 80 222 80 248 98 L 246 106 C 222 91 138 91 114 106 Z');
const CLAUSTRUM = { id: 'claustrum', k: 'line', d: 'M 93 102 C 87 118 87 138 93 154' };

export const PLATES = {
  thalamus: {
    title: 'Thalamic nuclei', sub: 'Left thalamus, lateral view', w: 330, h: 205, marks: [['A', 14, 108], ['P', 316, 108]],
    under: [E('lgn', 'g', [268, 177, 22, 12], [270, 183], 'LGN'), E('mgn', 'g', [224, 184, 15, 10], [224, 190], 'MGN')],
    clip: 'M 26 106 C 26 60 84 34 156 32 C 232 30 300 54 302 106 C 304 152 246 178 172 178 C 96 178 26 152 26 106 Z',
    inside: [
      R('va', 'g', 'M -20 -20 L 100 -20 C 92 80 100 150 110 240 L -20 240 Z', [66, 136], 'VA'),
      R('vla', 'g', 'M 100 -20 C 92 80 100 150 110 240 L 146 240 C 138 150 132 80 138 -20 Z', [119, 146], 'VLa'),
      R('vim', 'g', 'M 138 -20 C 132 80 138 150 146 240 L 180 240 C 174 150 168 80 172 -20 Z', [154, 148], 'Vim'),
      R('vpl', 'g', 'M 172 -20 C 168 80 174 150 180 240 L 216 240 C 208 150 204 100 206 -20 Z', [190, 150], 'VPL'),
      R('vpm', 'g', 'M 206 -20 C 204 100 208 150 216 240 L 262 240 L 262 -20 Z', [225, 142], 'VPM'),
      R('ld', 'g', 'M 100 -20 L 172 -20 C 169 60 169 100 171 116 C 150 113 122 110 98 110 C 96 80 97 40 100 -20 Z', [134, 100], 'LD'),
      R('lp', 'g', 'M 172 -20 L 262 -20 L 262 124 C 230 120 200 117 171 116 C 169 100 169 60 172 -20 Z', [187, 104], 'LP'),
      R('md', 'g', 'M 122 80 C 160 76 210 80 244 86 L 262 -20 L 84 -20 L 84 40 C 90 60 104 76 122 80 Z', [168, 57], 'MD'),
      R('an', 'g', 'M 122 80 C 104 76 90 60 84 40 L 84 -20 L -20 -20 L -20 106 L 26 106 C 64 98 100 86 122 80 Z', [62, 78], 'AN'),
      R('pul', 'g', 'M 240 -20 C 232 40 236 80 246 104 C 252 130 250 160 244 240 L 340 240 L 340 -20 Z', [274, 108], 'Pul'),
      // the internal medullary lamina: its stem, the two limbs round the anterior nucleus, and its widening round the centromedian
      B('iml', 'w', 'M 236 85 C 206 80 160 76 122 80 M 122 80 C 104 76 90 60 84 38 M 122 80 C 100 86 64 98 24 107', 8.6),
      E('iml2', 'w', [222, 97, 17, 13.5]),
      R('cl', 'g', 'M 150 78 C 165 73.6 190 75 204 80.6 C 190 83.2 165 82 150 78 Z'),
      E('cm', 'g', [222, 97, 12, 8.6], [222, 100], 'CM'),
    ],
  },
  cstn: {
    title: 'Coronal section', sub: 'Through the subthalamic nucleus', w: 360, h: 250, mirror: true, marks: [['R', 14, 20], ['L', 346, 20]],
    cortex: [{ edge: HEMI_EDGE, clip: HEMI, ribs: [{ id: 'm1', d: part(CONVEX, 0.42, 0.8) }, RIB_INS,
      { id: 'phg', d: `${part([[54, 222], [84, 234], [116, 226], [130, 212]], 0.72, 1)} C 136 204 140 196 139 187` }] }],
    mid0: [R('stem', 'w', 'M 134 158 C 142 172 156 182 162 196 C 150 202 148 224 160 234 L 162 250 L 198 250 L 200 234 C 212 224 210 202 198 196 C 204 182 218 172 226 158 C 208 148 152 148 134 158 Z')],
    half: [
      R('th', 'c', 'M 113 181 C 116 171 131 169 139 175 C 131 173 120 175 117 184 Z'),
      R('hip', 'g', 'M 119 185 C 119 176 133 174 140 180 C 146 186 142 196 132 196 C 124 196 119 191 119 185 Z', [131, 188.4], 'Hip'),
      R('lv', 'c', 'M 176 100 C 164 97 146 99 138 108 C 146 115 164 113 176 109 Z'),
      E('cd', 'g', [134, 112, 6.5, 5.5]),
      CLAUSTRUM,
      R('put', 'g', 'M 104 100 C 94 114 93 138 101 154 C 106 153 110 151 113 148 C 107 136 107 116 113 104 C 110 102 107 100 104 100 Z', [101, 129], 'Put'),
      R('gpe', 'g', 'M 113 104 C 107 116 107 136 113 148 C 118 147 122 145 126 143 C 121 133 121 119 124 110 C 120 108 117 106 113 104 Z', [115.5, 129], 'GPe'),
      R('gpi', 'g', 'M 124 110 C 121 119 121 133 126 143 C 132 141 138 137 141 132 C 139 124 133 115 124 110 Z', [130, 129], 'GPi'),
      R('thal', 'g', 'M 177 112 C 164 106 146 110 141 122 C 137 133 143 144 156 146 C 166 147 174 144 177 140 Z', [160, 130], 'Th'),
      E('stn', 'g', [143, 153, 10, 4.4, 24], [143, 155.4], 'STN'),
      E('sn', 'g', [152, 166, 12, 3.8, 20], [152, 168.4], 'SN'),
    ],
    mid1: [CALLOSUM, E('fx', 'w', [180, 105, 6, 4]), R('v3', 'c', 'M 178 111 L 182 111 L 182.6 146 L 180 151 L 177.4 146 Z')],
  },
  cstr: {
    title: 'Coronal section', sub: 'Through the striatum, in front of the anterior commissure', w: 360, h: 250, mirror: true, marks: [['R', 14, 20], ['L', 346, 20]],
    cortex: [{ edge: FRONTAL_EDGE, clip: FRONTAL, ribs: [RIB_INS] }, { edge: TPOLE, clip: TPOLE }],
    half: [
      CLAUSTRUM,
      R('lv', 'c', 'M 177 99 C 166 96 152 99 148 108 C 152 120 164 124 177 121 Z'),
      R('put', 'g', 'M 110 98 C 97 108 93 130 99 148 C 103 158 112 163 120 160 L 124 146 C 114 132 111 114 114 98 Z', [104, 130], 'Put'),
      R('alic', 'w', 'M 114 98 C 111 114 114 132 124 146 L 135 152 C 129 142 126 128 127 116 C 127 108 125 102 123 98 Z', [119.5, 120], 'IC'),
      R('cd', 'g', 'M 148 106 C 138 106 129 114 128 127 C 127 139 133 147 141 148 C 150 148 156 139 156 128 C 153 122 150 115 148 106 Z', [142, 130], 'Cd'),
      R('nac', 'g', 'M 120 160 C 122 154 128 150 134 152 C 142 152 150 152 154 156 C 158 162 154 170 146 172 C 136 174 124 170 120 160 Z', [138, 164.4], 'NAc'),
    ],
    mid1: [CALLOSUM, { id: 'sp', k: 'line', d: 'M 180 98 L 180 124', ink: true }],
  },
  medial: {
    title: 'Medial surface', sub: 'Midsagittal view', w: 340, h: 250, marks: [['A', 12, 20], ['P', 328, 20]],
    free: [
      R('cb', 'g', 'M 212 152 C 226 142 262 142 282 160 C 298 176 290 208 264 214 C 242 218 220 208 208 192 C 213 187 218 181 221 174 C 219 166 216 158 212 152 Z', [256, 190], 'Cb'),
      { id: 'cbf', k: 'line', d: 'M 222 174 C 238 168 256 170 270 178 M 240 171 C 244 162 252 158 260 158 M 222 176 C 236 184 250 196 256 206' },
      R('hemi', 'g', 'M 30 132 C 14 96 34 46 86 26 C 132 8 198 8 246 28 C 290 48 316 88 310 126 C 308 144 298 158 280 162 C 262 164 244 158 228 150 C 218 144 208 140 198 140 L 150 150 C 140 154 126 156 112 152 C 92 148 68 150 52 146 C 42 143 34 138 30 132 Z'),
      { id: 'sulci', k: 'line', d: 'M 176 11 C 180 22 176 32 182 44 M 272 46 C 264 70 262 90 250 112 M 250 114 C 268 122 288 128 308 128' },
      R('ofc', 'g', 'M 40 141 C 60 148 90 146 112 152 L 111 142 C 92 138 66 138 48 133 Z', [78, 145.6], 'OFC'),
      R('pcc', 'g', 'M 150 62.5 L 206 64 C 232 65 244 84 232 104 L 244 110 C 258 88 240 54 208 52 L 150 50 Z'),
      R('acc', 'g', 'M 90 106 C 82 88 92 62 132 62 L 150 62.5 L 150 50 L 126 50 C 80 54 64 94 86 118 Z', [118, 59], 'ACC'),
      R('scc', 'g', 'M 90 106 C 96 114 108 114 114 108 L 120 112 C 120 122 112 128 102 128 C 94 128 88 124 86 118 C 85 113 87 109 90 106 Z', [103, 122.6], 'SCC'),
      R('sp', 'w', 'M 112 100 C 110 92 116 86 134 86 L 188 87 C 196 88 202 92 204 98 C 180 100 150 100 134 106 C 126 110 124 116 124 122 C 118 116 113 108 112 100 Z'),
      R('cc', 'w', 'M 100 108 C 88 90 98 68 132 66 L 206 68 C 228 69 238 86 226 102 C 220 109 211 105 207 96 C 203 88 196 85 188 85 L 134 84 C 114 84 108 93 111 101 C 113 109 105 114 100 108 Z', [166, 78], 'CC'),
      R('mid', 'g', 'M 160 132 C 172 127 188 126 198 129 C 208 134 211 144 207 153 C 194 152 178 155 166 161 C 160 152 158 142 160 132 Z'),
      R('pons', 'g', 'M 166 161 C 150 166 147 186 157 198 C 161 203 167 206 173 206 C 184 205 196 201 204 195 C 209 182 209 166 207 153 C 194 152 178 155 166 161 Z', [178, 184], 'Pons'),
      R('med', 'g', 'M 173 206 C 176 220 177 236 177 250 L 197 250 C 197 232 199 212 204 195 C 196 201 184 205 173 206 Z'),
      R('v4', 'c', 'M 207 156 C 214 162 219 168 221 174 C 216 182 211 189 205 194 C 208 182 209 168 207 156 Z'),
      R('hyp', 'g', 'M 127 131 C 138 128 152 128 161 131 C 161 138 158 145 152 149 C 146 152 138 152 132 156 L 127 156 C 124 150 123 140 127 131 Z'),
      E('thal', 'g', [164, 116, 30, 13], [170, 119], 'Th'),
      B('fx', 'w', 'M 206 99 C 180 101 150 101 135 107 C 126 111 124 118 127 126 C 130 136 138 142 146 146', 4.2),
      E('och', 'w', [117, 147, 5, 3]), E('pit', 'g', [129, 166, 7, 5]), { id: 'stalk', k: 'line', d: 'M 129.5 156 L 129 161', ink: true },
      E('pin', 'g', [205, 124, 5, 3.5]),
      E('ac', 'ink', [126, 128, 2.6, 2.6]), E('pc', 'ink', [193, 126, 2, 2]),
      B('mfb', 'p', 'M 176 144 C 160 145 144 142 132 135 C 126 131 122 128 118 124', 3.6),
      B('itp', 'p', 'M 145 123 L 134 135', 3.6),
      E('bnst', 'p', [131, 121, 5, 3.4]),
      E('nbm', 'p', [121, 138, 6, 3.2]),
      E('ppn', 'p', [192, 154, 4.4, 6.4, -15]),
    ],
  },
};
/** Every region id a plate holds (the cortical strips too), for the targets' own check. */
export const regionIds = plate => new Set([...(plate.under || []), ...(plate.inside || []), ...(plate.mid0 || []), ...(plate.half || []), ...(plate.mid1 || []), ...(plate.free || []),
  ...(plate.cortex || []).flatMap(x => x.ribs || [])].map(s => s.id));

const shapeOf = (s, attrs) => (s.e
  ? `<ellipse cx="${s.e[0]}" cy="${s.e[1]}" rx="${s.e[2]}" ry="${s.e[3]}"${s.e[4] ? ` transform="rotate(${s.e[4]} ${s.e[0]} ${s.e[1]})"` : ''} ${attrs}/>`
  : `<path d="${s.d || s.band}" ${attrs}/>`);

/**
 * One plate's markup for its own viewBox (0 0 w h). `hit(id, side)` answers null or { op, dash } for a region ('R' or 'L' on a mirrored
 * plate, '' elsewhere): the region is then filled with the mark colour at that opacity. `c` is the kit's colours; `font` its face;
 * `uid` keeps the plate's clip paths its own in a document that holds several.
 */
export function drawPlate(plate, hit, c, font, uid = 'p') {
  const ink = c.ink, W = 1.5, base = { g: c.fill, w: c.page, c: c.hair, ink };
  const one = (s, side) => {
    const h = hit(s.id, side);
    if (s.k === 'line') return `<path d="${s.d}" fill="none" stroke="${s.ink ? ink : c.axis}" stroke-width="${s.ink ? W : 1}" stroke-linecap="round"/>`;
    if (s.band) {   // a tract: an inked band with its fill inside
      if (s.k === 'p' && !h) return `<path d="${s.band}" fill="none" stroke="${c.ink2}" stroke-width="1" stroke-dasharray="2.4 2" stroke-linecap="round"/>`;
      return `<path d="${s.band}" fill="none" stroke="${ink}" stroke-width="${s.w + 2 * W}" stroke-linecap="butt"/><path d="${s.band}" fill="none" stroke="${c.page}" stroke-width="${s.w}"/>`
        + (h ? `<path d="${s.band}" fill="none" stroke="${c.mark}" stroke-width="${s.w}" stroke-opacity="${h.op}"/>` : '');
    }
    if (s.k === 'p' && !h) return shapeOf(s, `fill="none" stroke="${c.ink2}" stroke-width="1" stroke-dasharray="2.4 2"`);
    const under = shapeOf(s, `fill="${s.k === 'p' ? c.fill : base[s.k]}" stroke="${ink}" stroke-width="${W}" stroke-linejoin="round"`);
    return h ? under + shapeOf(s, `fill="${c.mark}" fill-opacity="${h.op}" stroke="${ink}" stroke-width="${W}" stroke-linejoin="round"${h.dash ? ' stroke-dasharray="3 2"' : ''}`) : under;
  };
  const labels = (list, side, flip) => list.filter(s => s.label && s.at).map(s => {
    const h = hit(s.id, side), x = flip ? plate.w - s.at[0] : s.at[0];
    return `<text x="${x}" y="${s.at[1]}" font-size="7" text-anchor="middle" font-family="${font}" fill="${h && h.op > 0.6 ? c.page : c.ink2}">${s.label}</text>`;
  }).join('');
  const flip = inner => `<g transform="translate(${plate.w} 0) scale(-1 1)">${inner}</g>`;
  const both = f => (plate.mirror ? f('R') + flip(f('L')) : f(''));
  const out = [];
  // the cortical ribbon: the pial edge stroked inward, clipped to the hemisphere; a strip of it a target fills
  (plate.cortex || []).forEach((x, i) => {
    const id = `${uid}-k${i}`;
    out.push(`<clipPath id="${id}"><path d="${x.clip}"/></clipPath>`);
    const rib = side => (x.ribs || []).map(r => { const h = hit(r.id, side); return h ? `<path d="${r.d}" fill="none" stroke="${c.mark}" stroke-opacity="${h.op}" stroke-width="18"/>` : ''; }).join('');
    out.push(both(side => `<path d="${x.clip}" fill="${c.page}"/><g clip-path="url(#${id})"><path d="${x.edge}" fill="none" stroke="${ink}" stroke-width="20.6" stroke-linejoin="round"/><path d="${x.edge}" fill="none" stroke="${c.fill}" stroke-width="18" stroke-linejoin="round"/>${rib(side)}</g>`
      + `<path d="${x.edge}" fill="none" stroke="${ink}" stroke-width="${W + 0.3}" stroke-linejoin="round" stroke-linecap="round"/>`));
  });
  if (plate.under) out.push(plate.under.map(s => one(s, '')).join(''));
  if (plate.clip) {
    out.push(`<clipPath id="${uid}-c"><path d="${plate.clip}"/></clipPath><g clip-path="url(#${uid}-c)">${plate.inside.map(s => one(s, '')).join('')}</g>`
      + `<path d="${plate.clip}" fill="none" stroke="${ink}" stroke-width="${W + 0.4}" stroke-linejoin="round"/>`);
  }
  if (plate.mid0) out.push(plate.mid0.map(s => one(s, '')).join(''));
  if (plate.half) out.push(both(side => plate.half.map(s => one(s, side)).join('')));
  if (plate.mid1) out.push(plate.mid1.map(s => one(s, '')).join(''));
  if (plate.free) out.push(plate.free.map(s => one(s, '')).join(''));
  // labels last, never mirrored
  out.push(labels([...(plate.under || []), ...(plate.inside || []), ...(plate.mid0 || []), ...(plate.mid1 || []), ...(plate.free || [])], '', false));
  if (plate.half) out.push(plate.mirror ? labels(plate.half, 'R', false) + labels(plate.half, 'L', true) : labels(plate.half, '', false));
  for (const [t, x, y] of plate.marks || []) out.push(`<text x="${x}" y="${y}" font-size="8" text-anchor="middle" font-family="${font}" fill="${c.ink2}">${t}</text>`);
  return out.join('');
}
