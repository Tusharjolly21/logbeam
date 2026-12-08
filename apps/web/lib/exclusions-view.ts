/** The parser's messages are written for the API ("value is required"); the settings form shows them as sentences. */
export function exclusionErrorSentence(error: string): string {
  if (error === "value is required") return "Type a rule first.";
  return `${error.charAt(0).toUpperCase()}${error.slice(1)}.`;
}
