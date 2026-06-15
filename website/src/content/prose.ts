/**
 * A tiny, dependency-free content model for docs + blog bodies.
 * Rendered by <Prose /> — keeps long-form content as typed data instead of MDX,
 * so the site stays a pure static build with no extra toolchain.
 */
export type Block =
  | { type: "h2"; text: string; id?: string }
  | { type: "h3"; text: string; id?: string }
  | { type: "p"; text: string }
  | { type: "ul"; items: string[] }
  | { type: "ol"; items: string[] }
  | { type: "code"; lang?: string; code: string }
  | { type: "quote"; text: string }
  | { type: "table"; head: string[]; rows: string[][] };

/** Inline markdown supported by <Prose />: **bold**, `code`, [text](href). */
export type Body = Block[];
