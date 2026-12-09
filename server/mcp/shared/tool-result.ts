export function toolText(text: string) {
  return { content: [{ type: "text" as const, text }] };
}

export function toolError(error: unknown) {
  const message = error instanceof Error ? error.message : "Nepoznata greška.";
  return { content: [{ type: "text" as const, text: message }], isError: true };
}
