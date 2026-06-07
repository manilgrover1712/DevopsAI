"use client";

import { useState } from "react";
import ReactMarkdown from "react-markdown";
import { Bot, Copy, Check, ThumbsUp, ThumbsDown } from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

interface ChatMessageProps {
  role: "user" | "assistant";
  content: string;
  timestamp?: string; // ISO string
  isStreaming?: boolean; // show blinking cursor at end
  userInitial?: string; // default "U"
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatTime(iso?: string): string {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

// ─── CodeBlock (top-level so hooks rules are satisfied) ───────────────────────

function CodeBlock({
  children,
  className,
}: {
  children?: React.ReactNode;
  className?: string;
}) {
  const [codeCopied, setCodeCopied] = useState(false);
  const isBlock = Boolean(className?.startsWith("language-"));

  if (!isBlock) {
    return (
      <code
        className={`bg-dark-900/60 px-1.5 py-0.5 rounded text-primary-300 text-sm font-mono ${className ?? ""}`}
      >
        {children}
      </code>
    );
  }

  const text = (
    Array.isArray(children) ? children.flat().join("") : String(children ?? "")
  ).replace(/\n$/, "");

  return (
    <div className="relative group/code my-3">
      <pre className="bg-dark-950 border border-dark-700/60 rounded-xl p-4 overflow-x-auto">
        <code className="text-dark-200 text-sm font-mono">{text}</code>
      </pre>
      <button
        onClick={() => {
          navigator.clipboard.writeText(text);
          setCodeCopied(true);
          setTimeout(() => setCodeCopied(false), 2000);
        }}
        className="absolute top-2 right-2 p-1.5 rounded-lg bg-dark-800 border border-dark-700/60 text-dark-500 hover:text-dark-200 opacity-0 group-hover/code:opacity-100 transition-all"
      >
        {codeCopied ? (
          <Check className="w-3.5 h-3.5 text-success" />
        ) : (
          <Copy className="w-3.5 h-3.5" />
        )}
      </button>
    </div>
  );
}

// ─── ChatMessage ──────────────────────────────────────────────────────────────

export function ChatMessage({
  role,
  content,
  timestamp,
  isStreaming = false,
  userInitial = "U",
}: ChatMessageProps): JSX.Element {
  const [copied, setCopied] = useState(false);
  const [thumbsUp, setThumbsUp] = useState(false);
  const [thumbsDown, setThumbsDown] = useState(false);

  const isAssistant = role === "assistant";
  const formattedTime = formatTime(timestamp);

  const handleCopy = () => {
    navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (isAssistant) {
    return (
      <div className="flex flex-row items-start gap-3">
        {/* Assistant avatar */}
        <div className="w-8 h-8 rounded-xl flex-shrink-0 mt-0.5 bg-gradient-to-br from-primary-600/20 to-primary-700/20 border border-primary-600/25 flex items-center justify-center">
          <Bot className="w-4 h-4 text-primary-400" />
        </div>

        {/* Bubble + timestamp column */}
        <div className="max-w-[75%] min-w-0">
          {/* Bubble */}
          <div className="bg-dark-800/70 backdrop-blur-sm border border-dark-700/40 rounded-2xl rounded-tl-md px-4 py-3 min-w-0 break-words group/bubble relative">
            {/* Markdown content */}
            <div className="prose-chat">
              <ReactMarkdown
                components={{
                  code: ({ className, children }) => (
                    <CodeBlock className={className}>{children}</CodeBlock>
                  ),
                }}
              >
                {content}
              </ReactMarkdown>
            </div>

            {/* Streaming cursor */}
            {isStreaming && (
              <span className="inline-block w-0.5 h-4 bg-primary-400 ml-0.5 align-middle animate-pulse" />
            )}

            {/* Hover toolbar */}
            <div className="absolute -bottom-7 left-0 z-10">
              <div className="flex items-center gap-0.5 bg-dark-800 border border-dark-700/60 rounded-lg px-1 py-0.5 shadow-lg opacity-0 group-hover/bubble:opacity-100 transition-opacity duration-150">
                {/* Copy button */}
                <button
                  onClick={handleCopy}
                  className="p-1.5 rounded-md hover:bg-dark-700/60 transition-colors"
                  aria-label="Copy message"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-success" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-dark-500 hover:text-dark-200" />
                  )}
                </button>

                {/* Thumbs up */}
                <button
                  onClick={() => setThumbsUp((v) => !v)}
                  className="p-1.5 rounded-md hover:bg-dark-700/60 transition-colors"
                  aria-label="Thumbs up"
                >
                  <ThumbsUp
                    className={`w-3.5 h-3.5 ${thumbsUp ? "text-success" : "text-dark-500"}`}
                  />
                </button>

                {/* Thumbs down */}
                <button
                  onClick={() => setThumbsDown((v) => !v)}
                  className="p-1.5 rounded-md hover:bg-dark-700/60 transition-colors"
                  aria-label="Thumbs down"
                >
                  <ThumbsDown
                    className={`w-3.5 h-3.5 ${thumbsDown ? "text-danger" : "text-dark-500"}`}
                  />
                </button>
              </div>
            </div>
          </div>

          {/* Timestamp */}
          {formattedTime && (
            <p className="text-[11px] text-dark-600 mt-1 ml-1">{formattedTime}</p>
          )}
        </div>
      </div>
    );
  }

  // User message
  return (
    <div className="flex flex-row-reverse items-start gap-3">
      {/* User avatar */}
      <div className="w-8 h-8 rounded-xl flex-shrink-0 mt-0.5 bg-gradient-to-br from-dark-600 to-dark-700 flex items-center justify-center">
        <span className="text-xs font-bold text-dark-200 uppercase">
          {userInitial}
        </span>
      </div>

      {/* Bubble + timestamp column */}
      <div className="max-w-[75%] min-w-0">
        {/* Bubble */}
        <div className="bg-gradient-to-br from-primary-600 to-primary-700 text-white rounded-2xl rounded-tr-md px-4 py-3 shadow-lg shadow-primary-600/20 min-w-0 break-words group/bubble relative">
          <p className="text-sm leading-relaxed">{content}</p>
        </div>

        {/* Timestamp */}
        {formattedTime && (
          <p className="text-[11px] text-dark-600 mt-1 mr-1 text-right">
            {formattedTime}
          </p>
        )}
      </div>
    </div>
  );
}
