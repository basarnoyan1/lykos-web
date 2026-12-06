// Additional target plates for the pinned neurosurgery extension. The extension's renderer supplies the drawing style and laterality.
const region = (id, d, at, label, k = 'g') => ({ id, d, at, label, k });
const line = (id, d) => ({ id, d, k: 'line', ink: true });

const lateral = {
  title: 'Lateral surface', sub: 'Areas 9/46', w: 360, h: 148, mirror: true, marks: [['R', 15, 20], ['L', 345, 20]],
  half: [
    region('cerebellum', 'M 32 98 C 44 89 69 93 75 106 C 80 117 69 134 49 134 C 34 134 23 123 25 112 Z'),
    line('folia', 'M 29 111 C 41 106 57 106 68 113 M 29 119 C 41 115 56 116 65 121 M 34 126 C 45 123 52 123 58 126'),
    region('hemisphere', 'M 18 82 C 16 62 30 43 48 32 C 70 18 99 15 117 20 C 139 25 156 39 165 58 C 174 79 166 99 150 104 C 137 106 129 99 120 102 C 108 106 98 118 76 120 C 46 120 25 105 18 82 Z'),
    region('dlpfc', 'M 114 32 C 128 34 143 41 150 52 C 154 59 155 65 153 70 C 144 65 136 67 128 64 C 118 61 111 55 105 54 C 106 46 111 39 114 32 Z', [130, 54], '9/46', 'p'),
    line('central-sulcus', 'M 98 19 C 99 30 87 36 90 45 C 95 54 87 63 82 72'),
    line('lateral-sulcus', 'M 47 88 C 61 81 76 82 87 76 C 99 69 110 72 119 77 C 129 82 137 84 148 81'),
    line('frontal-sulci', 'M 108 36 C 123 39 132 46 145 48 M 101 57 C 115 59 126 72 145 70'),
    line('posterior-sulci', 'M 65 39 C 57 49 63 56 56 65 C 48 74 34 69 26 81 M 38 99 C 52 94 60 104 76 102 C 86 101 94 94 105 92'),
  ],
};

const skullBase = {
  title: 'Skull base', sub: 'Meckel’s cave', w: 360, h: 200, mirror: true,
  marks: [['R', 28, 24], ['L', 332, 24], ['A', 180, 13], ['P', 180, 196]],
  half: [
    region('fossae', 'M 178 30 C 148 18 113 19 83 31 C 54 42 38 63 36 94 C 32 125 54 157 83 173 C 109 186 148 187 175 169 C 181 150 180 126 180 104 L 179 67 Z'),
    region('petrous', 'M 49 126 C 72 117 90 105 114 94 L 154 82 C 149 96 141 108 126 119 C 103 133 82 145 66 151 Z', null, null, 'w'),
    line('trigeminal-root', 'M 170 118 C 155 111 146 104 141 96 C 135 88 126 84 117 82'),
    line('trigeminal-branches', 'M 118 81 C 122 64 138 56 150 53 M 115 81 C 112 67 123 60 130 56 M 111 83 C 104 80 97 75 94 69'),
    region('trigeminal', 'M 107 83 C 107 77 111 71 117 68 C 123 68 128 72 128 77 C 122 77 119 81 119 87 C 114 90 109 88 107 83 Z', [116, 79], 'GG', 'p'),
  ],
  mid1: [
    region('sella', 'M 165 63 C 170 58 190 58 195 63 L 193 72 Q 180 76 167 72 Z', [180, 69], 'Sella', 'w'),
    region('pons', 'M 159 104 Q 180 97 201 104 C 206 116 198 132 180 133 C 162 132 154 116 159 104 Z', [180, 119], 'Pons'),
  ],
};

const spine = {
  title: 'Spinal cord and roots', w: 320, h: 156, mirror: true, marks: [['L', 24, 23], ['R', 296, 23]],
  mid0: [region('cord', 'M 140 15 C 135 46 138 104 145 144 L 175 144 C 182 104 185 46 180 15 Z', null, null, 'w')],
  half: [
    line('ventral-root', 'M 145 110 C 125 108 110 108 92 114 C 77 119 69 115 58 111'),
    line('dorsal-root', 'M 143 70 C 119 69 115 78 107 89 C 91 109 76 117 58 111'),
    region('dorsal-columns', 'M 151 22 C 147 47 147 102 152 136 L 158 136 L 158 22 Z', null, null, 'p'),
    region('ganglion', 'M 112 82 C 109 80 102 85 98 91 C 93 97 91 103 96 105 C 101 107 107 102 110 96 C 114 90 117 84 112 82 Z', [103, 97], 'DRG', 'p'),
  ],
};

const SPINAL_TARGETS = [
  { id: 'dorsal-columns', label: 'Dorsal spinal cord', match: /\b(?:SCS|(?:spinal cord|dorsal column) stimulat\w*)\b/i },
  { id: 'ganglion', label: 'Dorsal root ganglion', match: /\b(?:DRG(?:-?S)?|dorsal root gangli(?:on|a))\b/i },
];
const SITE = /procedure|target|intervention|operation|surgery|surgical|site|location|level/i;

function spineStudy(study, { width = 560, kit }, drawPlate) {
  let field, marked;
  for (const candidate of study?.fields || []) {
    if (!SITE.test(candidate.label)) continue;
    const clauses = String(candidate.text).split(/;|\.\s|\s+vs\.?\s+|\s+(?:and|or)\s+(?=(?:left|right|no|without)\b)/i);
    marked = SPINAL_TARGETS.flatMap(target => {
      const named = clauses.filter(clause => {
        const match = target.match.exec(clause);
        return match && !/\b(?:no|without)(?:\s+(?:left|right|bilateral|additional|planned))?\s+$/i.test(clause.slice(0, match.index));
      });
      if (!named.length) return [];
      const sides = named.map(clause => {
        const left = /\bleft\b/i.test(clause), right = /\bright\b/i.test(clause);
        return /\bbilateral\b/i.test(clause) || left === right ? '' : left ? 'L' : 'R';
      });
      return [{ ...target, side: target.id === 'ganglion' && new Set(sides).size === 1 ? sides[0] : '' }];
    });
    if (marked.length) { field = candidate; break; }
  }
  if (!field) return null;
  // The renderer mirrors a radiologic section. In this posterior view the patient's left is on the viewer's left.
  const hit = (id, half) => {
    const side = half === 'R' ? 'L' : 'R';
    return marked.some(t => t.id === id && (!t.side || t.side === side)) ? { op: 1 } : null;
  };
  const w = Math.min(spine.w, width), h = Math.round(spine.h * w / spine.w) + 42;
  const labels = marked.map((t, i) => `<text x="1" y="${h - 23 + i * 17}" fill="${kit.color.ink}" font-size="${kit.size.small}" font-family="${kit.esc(kit.font)}">${kit.esc(t.label)}${t.side ? `, ${t.side === 'L' ? 'left' : 'right'}` : ''}</text>`).join('');
  const drawing = drawPlate(spine, hit, kit.color, kit.esc(kit.font), 'nt-spine');
  return { title: 'Surgical target', source: field.label, note: 'Posterior schematic, not to scale',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${kit.esc(spine.title)}"><svg width="${w}" height="${h - 42}" viewBox="0 0 ${spine.w} ${spine.h}">${drawing}</svg>${labels}</svg>` };
}

/** Give the pinned extension its missing regions. A newer extension's own plates take precedence. */
export function withStudyTargets(addon, { PLATES, drawPlate }, { targetById }) {
  for (const [id, plate] of [['dlpfc', lateral], ['trigeminal', skullBase]]) {
    const target = targetById(id);
    if (!target || target.plate) continue;
    PLATES[id] = plate;
    Object.assign(target, { plate: id, regions: [id] });
  }
  return { ...addon, studyVisuals: (addon.studyVisuals || []).map(visual => visual.id !== 'surgical-target' ? visual : {
    ...visual,
    draw(study, opts) {
      const existing = visual.draw(study, opts);
      if (existing?.title === 'Surgical target') return existing;
      return spineStudy(study, opts, drawPlate) || existing;
    },
  }) };
}
