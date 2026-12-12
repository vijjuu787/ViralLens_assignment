const UNIT_MS = {
  s: 1_000,
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000,
} as const;

const DURATION_PATTERN = /^(\d+)(s|m|h|d)$/;
const MAX_DURATION_MS = 24 * 60 * 60 * 1000;

export function parseDurationMs(value: string): number | undefined {
  const match = DURATION_PATTERN.exec(value);
  const amountText = match?.[1];
  const unit = match?.[2];

  if (!amountText || !unit || !(unit in UNIT_MS)) {
    return undefined;
  }

  const amount = Number(amountText);
  const milliseconds = amount * UNIT_MS[unit as keyof typeof UNIT_MS];

  if (!Number.isSafeInteger(milliseconds) || milliseconds <= 0 || milliseconds > MAX_DURATION_MS) {
    return undefined;
  }

  return milliseconds;
}
