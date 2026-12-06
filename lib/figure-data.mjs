// Native Make a figure draws referenced outputs only when the chosen source or study filter needs one.
import { projectFigureData } from './project-figure-data.mjs';
import { renderLinkedOutput } from './output-render.mjs';
export { figureStudy, outputTitle, outputStudyRefs } from './project-figure-data.mjs';
export function figureData(s, opts = {}) { return projectFigureData(s, { ...opts, renderLinked: renderLinkedOutput }); }
