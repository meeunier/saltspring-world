export type WheelPreference = 'auto' | 'pan' | 'zoom';

// Browsers expose no reliable device ID. Keep the decision stable through
// momentum, including the small deltas at the end of a wheel burst.
export function wheelInput() {
  let last = -Infinity;
  let pan = false;
  return (event: WheelEvent, preference: WheelPreference, height: number) => {
    const { deltaMode, deltaX, deltaY, timeStamp, ctrlKey, shiftKey } = event;
    const unit = deltaMode === 1 ? 16 : deltaMode === 2 ? height : 1;
    const dx = deltaX * unit,
      dy = deltaY * unit;
    if (!ctrlKey) {
      if (timeStamp - last > 180 || deltaMode !== 0)
        pan = deltaMode === 0 && (dx !== 0 || Math.abs(dy) < 48 || !Number.isInteger(dy));
      last = timeStamp;
      if (preference === 'pan' || (preference === 'auto' && pan))
        return { kind: shiftKey ? 'orbit' : 'pan', dx: -dx, dy: -dy } as const;
    }
    const exponent = dy * (ctrlKey ? 0.01 : 0.002);
    return { kind: 'zoom', factor: Math.exp(Math.max(-0.35, Math.min(0.35, exponent))) } as const;
  };
}
