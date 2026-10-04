// Web stand-in for the haptic map (product doc §6). Vibrates where the browser supports it.
const patterns = {
  selection: 8,
  light: 12,
  warning: [20, 60, 20],
  success: [12, 40, 24],
  critical: [40, 120, 40],
} as const;

export function haptic(kind: keyof typeof patterns) {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) {
    navigator.vibrate(patterns[kind] as number | number[]);
  }
}
