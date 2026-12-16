export function toolText(text: string) {
  return { content: [{ type: "text" as const, text }] };
}

export function toolError(error: unknown) {
  const message = error instanceof Error ? error.message : "Unknown error.";
  return { content: [{ type: "text" as const, text: message }], isError: true };
}
