"use client";
import { useEffect, useRef } from "react";
import { Send, Loader2 } from "lucide-react";

interface ChatInputProps {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  disabled?: boolean;
  suggestedPrompts?: string[];
  onPromptSelect?: (prompt: string) => void;
  placeholder?: string;
  modelName?: string;
}

export function ChatInput({
  value,
  onChange,
  onSend,
  disabled,
  suggestedPrompts,
  onPromptSelect,
  placeholder,
  modelName,
}: ChatInputProps): JSX.Element {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [value]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!disabled && value.trim()) onSend();
    }
  };

  return (
    <div className="flex flex-col w-full">
      {suggestedPrompts && suggestedPrompts.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-3">
          {suggestedPrompts.map((p, i) => (
            <button
              key={i}
              type="button"
              onClick={() => onPromptSelect?.(p)}
              className="text-xs px-3 py-1.5 rounded-full bg-dark-800/60 border border-dark-700/40 text-dark-300 hover:text-dark-100 hover:border-primary-600/40 hover:bg-primary-600/10 transition-all"
            >
              {p}
            </button>
          ))}
        </div>
      )}

      <div className="relative flex-1">
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={disabled}
          placeholder={placeholder ?? "Ask about your infrastructure…"}
          rows={1}
          className="input resize-none overflow-y-auto leading-6 w-full pr-12 min-h-[44px] transition-all duration-150"
          style={{ maxHeight: "160px" }}
        />
        <button
          type="button"
          onClick={onSend}
          disabled={disabled || !value.trim()}
          className="absolute right-2 bottom-2 p-2 rounded-lg bg-primary-600 hover:bg-primary-500 text-white disabled:opacity-40 disabled:cursor-not-allowed transition-all active:scale-95"
        >
          {disabled ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Send className="w-4 h-4" />
          )}
        </button>
      </div>

      <div className="flex items-center justify-between mt-2 px-1">
        <p className="text-[11px] text-dark-600">
          <kbd className="font-mono bg-dark-800/60 border border-dark-700/40 px-1 rounded text-[10px]">
            Enter
          </kbd>{" "}
          to send{" · "}
          <kbd className="font-mono bg-dark-800/60 border border-dark-700/40 px-1 rounded text-[10px]">
            ⇧ Enter
          </kbd>{" "}
          for newline
        </p>
        {modelName && (
          <span className="text-[11px] text-dark-500 flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-success inline-block" />
            {modelName}
          </span>
        )}
      </div>
    </div>
  );
}
