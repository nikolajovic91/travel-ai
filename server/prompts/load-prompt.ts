import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

/**
 * Prompts live in server/prompts/<name>.md, with a version at the top:
 *
 *   ---
 *   version: 3
 *   ---
 *   You are a trip planning assistant. ...
 *   {{calendar}}
 *
 * Bump the version whenever the text changes, so eval results say which prompt
 * they measured. The hash changes on any edit, even if the version was not bumped.
 */
export interface Prompt {
  name: string;
  version: number;
  /** First 7 characters of the SHA-256 of the file, like a short git hash. */
  hash: string;
  text: string;
}

/** Every prompt loaded so far, so evals can print what they tested. */
const loaded = new Map<string, Prompt>();

/** Splits a prompt file into its version and text. Exported for tests. */
export function parsePrompt(name: string, file: string): Omit<Prompt, "text"> & { body: string } {
  const match = file.match(/^---\nversion: (\d+)\n---\n([\s\S]*)$/);
  if (!match) {
    throw new Error(`Prompt ${name} must start with "---", "version: <number>", "---".`);
  }
  const hash = createHash("sha256").update(file).digest("hex").slice(0, 7);
  // The file ends with a newline; the prompt itself does not.
  return { name, version: Number(match[1]), hash, body: match[2].replace(/\n$/, "") };
}

/** Puts values into {{placeholders}}. A placeholder without a value is an error. */
export function fillPlaceholders(
  name: string,
  body: string,
  values: Record<string, string>,
): string {
  return body.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
    if (!(key in values)) throw new Error(`Prompt ${name} needs a value for {{${key}}}.`);
    return values[key];
  });
}

export function loadPrompt(name: string, values: Record<string, string> = {}): string {
  const file = readFileSync(new URL(`./${name}.md`, import.meta.url), "utf8");
  const { body, ...meta } = parsePrompt(name, file);
  const prompt = { ...meta, text: fillPlaceholders(name, body, values) };
  loaded.set(name, prompt);
  return prompt.text;
}

/** For eval output, e.g. "travel-agent v1 (a3f9c21)". */
export function loadedPrompts(): string[] {
  return [...loaded.values()].map((p) => `${p.name} v${p.version} (${p.hash})`);
}
