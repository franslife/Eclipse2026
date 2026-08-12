export function moonOffsetPercent(progress: number) {
  const clampedProgress = Math.max(0, Math.min(1, progress));
  return -100 + clampedProgress * 200;
}
