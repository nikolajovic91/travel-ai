/** A price for the UI: "free" for 0, whole euros without decimals. */
export function euros(value: number): string {
  return value === 0 ? "free" : `€${value.toFixed(value % 1 === 0 ? 0 : 2)}`;
}
