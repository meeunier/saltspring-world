const key = 'saltspring.movementHintDismissed';

export function setupMovementHint(hint: HTMLElement, close: HTMLButtonElement, canvas: HTMLCanvasElement) {
  try {
    if (localStorage.getItem(key) === '1') return;
  } catch {
    // Storage may be unavailable in embedded views.
  }
  hint.hidden = false;
  close.onclick = () => {
    hint.hidden = true;
    canvas.focus({ preventScroll: true });
    try {
      localStorage.setItem(key, '1');
    } catch {
      // Dismissal still applies for this visit.
    }
  };
}
