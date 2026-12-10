/** Separate visual weight without changing a single character of the display value. */
export function splitFormattedAmount(value: string) {
  const parts = /^(\D*?)(\d[\d,\u00a0\u202f]*?)(\.\d+)?(\D*)$/u.exec(value);
  return parts
    ? { prefix: parts[1], integer: parts[2], fraction: parts[3] ?? '', suffix: parts[4] }
    : { prefix: '', integer: value, fraction: '', suffix: '' };
}
