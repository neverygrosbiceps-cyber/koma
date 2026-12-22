// Bottom sheets can be pulled down by their header to put them away.
export function pullable(sheet, handle, close) {
  let y0 = 0, y = 0, at = 0, id = null;
  handle.addEventListener('pointerdown', e => {
    if (id !== null || e.target.closest('button')) return;
    id = e.pointerId; y0 = y = e.clientY; at = e.timeStamp;
    handle.setPointerCapture(id); sheet.style.transition = 'none';
  });
  handle.addEventListener('pointermove', e => {
    if (e.pointerId !== id) return;
    y = e.clientY;
    const d = y - y0;
    sheet.style.transform = `translateY(${d > 0 ? d : d / 8}px)`;
  });
  const end = e => {
    if (e.pointerId !== id) return;
    id = null;
    const d = y - y0, away = e.type === 'pointerup' && (d > 110 || (d > 24 && d / Math.max(1, e.timeStamp - at) > 0.4));
    sheet.style.transition = '';
    sheet.getBoundingClientRect(); // so it glides on from where the finger left it
    sheet.style.transform = '';
    if (away) close();
  };
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', end);
}
