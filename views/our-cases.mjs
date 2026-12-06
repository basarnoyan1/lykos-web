// Case (plan v1, Patients: "Patients | Case"): the review's own patients (lib/own-cases.mjs), each on one page, as Patients › Our cases draws
// them (views/own-cases.mjs), reached from the Patients row's section switch beside Patients and Datasets. The present case is still a row of
// Patients too; a field's link opens its row and cell there.
import { views_registry$REGISTRY as REGISTRY } from "../boot.mjs";
import { store$get as get } from "../boot.mjs";
import { ownCases } from '../lib/own-cases.mjs';
import { renderOwnCases } from './own-cases.mjs';
import { lib_dates$plural as plural } from "../boot.mjs";

export const meta = { title: 'Case', icon: 'user' };
export const count = (...a) => REGISTRY.ourCases.count(...a);

/** The title bar: the page's name and how many own patients it holds; nothing to make here (a case is a row of Patients). */
export function page() {
  return { title: 'Case', status: { text: plural(ownCases(get()).length, 'patient'), ch: 12 }, actions: [], overflow: [] };
}

export function render(el, ctx) {
  renderOwnCases(el, ctx, { open: async (id, column) => {
    const patients = await import('./patients.mjs');
    patients.reveal(id, { column });
    ctx.go?.('patients');
  } });
}
