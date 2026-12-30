const SENSITIVE_KEY = /(?:pass(?:word|token)?|serviceToken|ssecurity|token|apiKey|authorization|cookie|secret|hash)/i;

/** Remove credentials from objects before they reach logs or diagnostics. */
export function redactSensitive(value: unknown, depth = 0): unknown {
  if (depth > 8 || value == null) return value;
  if (Array.isArray(value)) return value.map((item) => redactSensitive(item, depth + 1));
  if (typeof value !== 'object') return value;

  const result: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    result[key] = SENSITIVE_KEY.test(key) ? '[REDACTED]' : redactSensitive(item, depth + 1);
  }
  return result;
}
