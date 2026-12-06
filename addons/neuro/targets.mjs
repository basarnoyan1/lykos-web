// Surgical targets read from a study's procedure as written ("Bilateral STN DBS", "Unilateral MRgFUS thalamotomy (Vim)", "intraputaminal
// AAV2-neurturin"), and the region of a schematic plate each one is (neuro/atlas.mjs): a nucleus of the thalamus, the subthalamic
// nucleus on the coronal section through it, the subcallosal cingulate on the medial surface. A target with no region on a plate (the
// dorsolateral prefrontal cortex, the Gasserian ganglion) is named in the figure's list and not drawn. No imports from the app.

// [id, name, short name, names (case-insensitive), abbreviations (case-sensitive, whole), plate, its regions]
const T = (id, name, abbr, names, abbrs, plate = null, regions = []) => ({ id, name, abbr, names, abbrs, plate, regions });
export const TARGETS = [
  // thalamic nuclei first: a named nucleus stands for the thalamus (generic `thalamus` is dropped when one is found)
  T('ant', 'Anterior nucleus of the thalamus', 'ANT', /anterior (thalamic )?nucle(us|i) of (the )?thalamus|anterior thalamic nucle|anterior thalamus/, /ANT|AN|ATN/, 'thalamus', ['an']),
  T('cm', 'Centromedian thalamus', 'CM', /centro-?median|centre-?median|parafascicular|\bce-?pf\b|\(intralaminar\)(?! thalam)/, /CM|CM-Pf|CMPf|CM-Voi|Ce-Pf/, 'thalamus', ['cm']),
  T('vim', 'Ventral intermediate thalamus', 'Vim', /ventral intermediate|ventralis intermedius|\bvim\b/, /VIM|Vim/, 'thalamus', ['vim']),
  T('vc', 'Sensory thalamus (VPL/VPM)', 'VPL/VPM', /sensory thalam|ventral posterior|ventroposter|\bvpm\b|\bvpl\b/, /VPM|VPL/, 'thalamus', ['vpl', 'vpm']),
  T('cl', 'Central lateral thalamus', 'CL', /central lateral|medial thalamotomy|central-anterior/, /CLT/, 'thalamus', ['cl']),
  T('pulvinar', 'Pulvinar', 'Pul', /pulvinar/, null, 'thalamus', ['pul']),
  T('thalamus', 'Thalamus', 'Thal', /\bthalam(us|ic)\b(?! peduncle)/, null, 'thalamus', ['an', 'va', 'vla', 'vim', 'vpl', 'vpm', 'ld', 'lp', 'md', 'pul', 'cm']),
  T('stn', 'Subthalamic nucleus', 'STN', /subthalam(ic|otomy)/, /STN/, 'cstn', ['stn']),
  T('gpi', 'Internal globus pallidus', 'GPi', /pallid(al|um|otomy)|globus pallidus/, /GPi/, 'cstn', ['gpi']),
  T('putamen', 'Putamen', 'Put', /putam(en|inal|enal)|striatal implant|postcommissural/, null, 'cstn', ['put']),
  T('sn', 'Substantia nigra', 'SN', /substantia nigra|nigral/, /SNc|SNr/, 'cstn', ['sn']),
  T('vcvs', 'Ventral capsule / ventral striatum', 'VC/VS', /ventral (capsule|caudate)\/ventral striatum/, /VC\/VS/, 'cstr', ['alic', 'nac']),
  T('nac', 'Nucleus accumbens', 'NAc', /accumbens|ventral striatum/, /NAc|NAcc|NAC|VS/, 'cstr', ['nac']),
  T('bnst', 'Bed nucleus of the stria terminalis', 'BNST', /bed nucleus|stria terminalis/, /BNST|BST/, 'medial', ['bnst']),
  T('alic', 'Anterior limb of the internal capsule', 'ALIC', /anterior limbs? of the internal capsule|internal capsule|capsulotomy|ventral capsule/, /ALIC|vALIC|IC/, 'cstr', ['alic']),
  T('itp', 'Inferior thalamic peduncle', 'ITP', /inferior thalamic peduncle/, /ITP/, 'medial', ['itp']),
  T('fornix', 'Fornix', 'Fx', /fornix|fornical/, null, 'medial', ['fx']),
  T('nbm', 'Nucleus basalis of Meynert', 'NBM', /basalis|meynert/, /NBM|Ch4i?/, 'medial', ['nbm']),
  T('mfb', 'Medial forebrain bundle', 'MFB', /medial forebrain bundle/, /slMFB|MFB/, 'medial', ['mfb']),
  T('ppn', 'Pedunculopontine nucleus area', 'PPN', /pedunculopontine|mesencephalic locomotor|cuneiform/, /PPN|PPNa|MLR/, 'medial', ['ppn']),
  T('scc', 'Subcallosal cingulate', 'SCC', /subcallosal|subgenual|cg ?25/, /SCC|SCG|Cg25/, 'medial', ['scc']),
  T('acc', 'Dorsal anterior cingulate', 'ACC', /anterior cingulate|cingulotomy/, /ACC|dACC/, 'medial', ['acc']),
  T('ofc', 'Orbitofrontal cortex', 'OFC', /orbitofrontal/, /OFC/, 'medial', ['ofc']),
  T('dlpfc', 'Dorsolateral prefrontal cortex', 'DLPFC', /dorsolateral prefrontal|brodmann area 9/, /DLPFC/),
  T('motor', 'Motor cortex', 'M1', /motor cortex|motor hand area|precentral|motor representation/, /M1|MCS/, 'cstn', ['m1']),
  T('insula', 'Insula', 'Ins', /insula/, /PSI/, 'cstn', ['ins']),
  T('hippocampus', 'Hippocampus', 'Hip', /(?<!para)hippocamp/, null, 'cstn', ['hip']),
  T('parahippocampal', 'Parahippocampal cortex', 'PHC', /parahippocamp/, /PHC/, 'cstn', ['phg']),
  T('cerebellum', 'Cerebellar cortex', 'Cb', /cerebell(ar|um)/, null, 'medial', ['cb']),
  T('ventricle', 'Lateral ventricle', 'LV', /intracerebroventricular|ventricular catheter|lateral ventricle|ommaya|intraventricular|ventriculoperitoneal|foramen of monro/, /ICV/, 'cstn', ['lv']),
  T('trigeminal', 'Gasserian ganglion (Meckel’s cave)', 'GG', /gasserian|meckel|trigeminal ganglion|foramen ovale/, null),
];
const BY = Object.fromEntries(TARGETS.map(t => [t.id, t]));
/** Targets off the medial plate's plane: the figure says they are shown in projection. */
export const IN_PROJECTION = new Set(['bnst', 'nbm', 'itp', 'mfb', 'ppn']);
/** What the figure says of a target whose region is not the target's own outline. */
export const TARGET_NOTES = { thalamus: 'No nucleus is named: the whole thalamus is marked' };
// a nucleus of the thalamus stands for it; the generic target is dropped when one is named
const PART_OF = { thalamus: ['ant', 'cm', 'vim', 'vc', 'cl', 'pulvinar', 'itp'], nac: ['vcvs'], alic: ['vcvs'], acc: ['scc'] };
// a phrase that names a target the comparison does not test: the rest of the clause after it is background
const BACKGROUND_AFTER = /\b(added to|under (constant|chronic)|in addition to|combined with|with \S+ (stimulation|DBS) (on|held))\b/i;
const NOT_TESTED = /\bnot stimulated\b|\bco-?implanted\b|\bnot (randomi[sz]ed|tested)\b/i;
const COMPARISON = /\brandomi[sz]ed comparison (is|of)\b/i;

const abbrRe = list => new RegExp(`(?<![A-Za-z0-9])(?:${list.source})(?![A-Za-z])`);
const sideOf = t => {
  const s = t.toLowerCase();
  if (/\bunilateral or bilateral\b|\buni- or bilateral\b/.test(s)) return 'unilateral or bilateral';
  if (/\bbilateral|\bboth (sides|hemispheres)\b|per side|each (side|hemisphere)|each (cm|stn|gpi)\b/.test(s)) return 'bilateral';
  const left = /\bleft\b/.test(s), right = /\bright\b/.test(s);
  if (left && !right) return 'left';
  if (right && !left) return 'right';
  if (/\bunilateral|contralateral|opposite the/.test(s)) return 'unilateral';
  return '';
};
/** The targets one clause names: [{ id, phrase }] in the order written, a nucleus of the thalamus standing for it. */
function named(clause) {
  const low = clause.toLowerCase(), found = [];
  for (const t of TARGETS) {
    const m = t.names.exec(low) || (t.abbrs && abbrRe(t.abbrs).exec(clause));
    if (m) found.push({ id: t.id, at: m.index, phrase: m[0] });
  }
  const ids = new Set(found.map(f => f.id));
  return found.filter(f => !(PART_OF[f.id] || []).some(p => ids.has(p))).sort((a, b) => a.at - b.at);
}

/**
 * The targets a procedure names: [{ id, name, abbr, side, role, phrase }]. `side` is 'bilateral', 'left', 'right', 'unilateral' (side not
 * given), 'unilateral or bilateral' (by patient) or '' (not said); `role` is 'tested' or 'background' (implanted but not stimulated in the blinded phase, the chronic stimulation a
 * new target is added to, the target held constant while another is compared). Each target once; the tested reading wins.
 */
export function localize(text) {
  const src = String(text ?? '');
  if (!src.trim()) return [];
  const whole = sideOf(src), clauses = src.split(/;|\.\s/), out = new Map();
  const compared = clauses.some(c => COMPARISON.test(c)), head = c => { const m = BACKGROUND_AFTER.exec(c); return m ? c.slice(0, m.index) : c; };
  const heads = clauses.filter(c => COMPARISON.test(c)).map(head);
  for (const c of clauses) {
    const cut = BACKGROUND_AFTER.exec(c), parts = cut ? [[c.slice(0, cut.index), false], [c.slice(cut.index), true]] : [[c, false]];
    for (const [part, back] of parts) {
      const side = sideOf(part) || sideOf(c) || whole;
      for (const f of named(part)) {
        const role = back || NOT_TESTED.test(part) || (compared && !COMPARISON.test(c) && !heads.some(x => named(x).some(g => g.id === f.id))) ? 'background' : 'tested';
        const was = out.get(f.id);
        if (!was || (was.role === 'background' && role === 'tested')) out.set(f.id, { id: f.id, name: BY[f.id].name, abbr: BY[f.id].abbr, side: was?.side || side, role, phrase: f.phrase });
      }
    }
  }
  return [...out.values()];
}
export const targetById = id => BY[id] || null;
