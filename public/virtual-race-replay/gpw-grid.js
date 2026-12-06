// Ribbon Studio metres: the back straight runs towards +x into a right turn.
export function gpwGridSlot(position) {
  const slot = Math.max(1, Number(position) || 1);
  return { x: 32.6 - 2 * slot, y: 19.9, lane: slot % 2 ? -.42 : .42 };
}
