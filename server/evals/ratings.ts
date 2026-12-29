/** Reads "## 3. name" headings and the "Your verdict:" line that follows each. */
export function readRatings(markdown: string): Map<number, boolean> {
  const ratings = new Map<number, boolean>();
  let current: number | undefined;
  for (const line of markdown.split("\n")) {
    const heading = line.match(/^## (\d+)\./);
    if (heading) current = Number(heading[1]);
    const verdict = line.match(/^\*\*Your verdict:\*\*\s*(YES|NO|DA|NE)\b/i);
    if (verdict && current !== undefined) {
      ratings.set(current, ["YES", "DA"].includes(verdict[1].toUpperCase()));
    }
  }
  return ratings;
}
