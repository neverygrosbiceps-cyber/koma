// Runs the page analysis off the main thread.
import { detect } from './panels.js';
import { findText } from './text.js';

export const analyse = ({ page, letters }) => ({
  ...detect(page.gray, page.W, page.H),
  text: letters ? findText(letters.gray, letters.W, letters.H) : [],
});

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  self.onmessage = e => {
    try { self.postMessage({ id: e.data.id, result: analyse(e.data) }); }
    catch (error) { self.postMessage({ id: e.data.id, error: String(error) }); }
  };
}
