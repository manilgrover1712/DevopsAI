import Link from "next/link";
import { Fragment } from "react";
import type { Block, Body } from "@/content/prose";

/** Parse a small inline markdown subset: **bold**, *italic*, `code`, [text](href). */
function renderInline(text: string): React.ReactNode {
  const tokens = text.split(
    /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g,
  );
  return tokens.map((tok, i) => {
    if (!tok) return null;
    if (tok.startsWith("**") && tok.endsWith("**")) {
      return <strong key={i}>{tok.slice(2, -2)}</strong>;
    }
    if (tok.startsWith("*") && tok.endsWith("*")) {
      return <em key={i}>{tok.slice(1, -1)}</em>;
    }
    if (tok.startsWith("`") && tok.endsWith("`")) {
      return <code key={i}>{tok.slice(1, -1)}</code>;
    }
    const link = tok.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (link) {
      const [, label, href] = link;
      const external = href.startsWith("http");
      return external ? (
        <a key={i} href={href} target="_blank" rel="noreferrer noopener">
          {label}
        </a>
      ) : (
        <Link key={i} href={href}>
          {label}
        </Link>
      );
    }
    return <Fragment key={i}>{tok}</Fragment>;
  });
}

function slugify(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function renderBlock(block: Block, i: number): React.ReactNode {
  switch (block.type) {
    case "h2":
      return (
        <h2 key={i} id={block.id ?? slugify(block.text)}>
          {block.text}
        </h2>
      );
    case "h3":
      return (
        <h3 key={i} id={block.id ?? slugify(block.text)}>
          {block.text}
        </h3>
      );
    case "p":
      return <p key={i}>{renderInline(block.text)}</p>;
    case "ul":
      return (
        <ul key={i}>
          {block.items.map((it, j) => (
            <li key={j}>{renderInline(it)}</li>
          ))}
        </ul>
      );
    case "ol":
      return (
        <ol key={i}>
          {block.items.map((it, j) => (
            <li key={j}>{renderInline(it)}</li>
          ))}
        </ol>
      );
    case "code":
      return (
        <pre key={i}>
          <code>{block.code}</code>
        </pre>
      );
    case "quote":
      return <blockquote key={i}>{renderInline(block.text)}</blockquote>;
    case "table":
      return (
        <div key={i} className="my-6 overflow-x-auto">
          <table>
            <thead>
              <tr>
                {block.head.map((h, j) => (
                  <th key={j}>{renderInline(h)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, r) => (
                <tr key={r}>
                  {row.map((cell, c) => (
                    <td key={c}>{renderInline(cell)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    default:
      return null;
  }
}

export function Prose({ body, className }: { body: Body; className?: string }) {
  return <div className={`prose-docs ${className ?? ""}`}>{body.map(renderBlock)}</div>;
}
