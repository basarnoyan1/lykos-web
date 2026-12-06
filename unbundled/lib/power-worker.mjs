import { simulatePower } from './power-simulation.mjs';

self.onmessage = ({ data }) => {
  try { self.postMessage(simulatePower(data)); }
  catch (err) { self.postMessage({ reason: `Power calculation failed. ${err.message || err}` }); }
};
