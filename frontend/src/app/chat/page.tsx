"use client";

import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { chatApi, ProposedActionFrame } from "@/lib/api";
import { useRequireFeature } from "@/hooks/useRequireFeature";
import { PageLayout } from "@/components/PageLayout";
import ReactMarkdown from "react-markdown";
import { Send, Bot, User, Sparkles, ShieldCheck, X } from "lucide-react";
import toast from "react-hot-toast";

interface Message { id?: number; role: "user" | "assistant"; content: string }
interface PendingAction { action_token: string; plan_md: string }
interface ChatHistoryItem { id: number; message: string; response: string | null }

export default function ChatPage() {
  const user = useRequireFeature("chat");
  const queryClient = useQueryClient();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);

  const { data: history } = useQuery<ChatHistoryItem[]>({
    queryKey: ["chatHistory"],
    queryFn: () => chatApi.history().then((r) => r.data),
    enabled: !!user,
  });

  useEffect(() => {
    if (history) {
      const msgs: Message[] = [];
      history.forEach((h) => {
        msgs.push({ id: h.id, role: "user", content: h.message });
        if (h.response) msgs.push({ id: h.id, role: "assistant", content: h.response });
      });
      setMessages(msgs);
    }
  }, [history]);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  const handleSend = async () => {
    if (!input.trim() || sending) return;
    const userMsg = input.trim();
    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: userMsg }]);
    setSending(true);
    setStreaming(true);

    // Placeholder assistant message we mutate as tokens arrive.
    let assistantStarted = false;
    const appendToken = (content: string) => {
      setStreaming(false);
      setMessages((prev) => {
        if (!assistantStarted) {
          assistantStarted = true;
          return [...prev, { role: "assistant", content }];
        }
        const next = [...prev];
        next[next.length - 1] = { role: "assistant", content: next[next.length - 1].content + content };
        return next;
      });
    };

    try {
      await chatApi.stream(userMsg, {
        onToken: appendToken,
        onAction: (frame: ProposedActionFrame) => {
          setStreaming(false);
          setMessages((prev) => [...prev, { role: "assistant", content: frame.plan_md }]);
          setPendingAction({ action_token: frame.action_token, plan_md: frame.plan_md });
        },
        onError: (detail) => {
          toast.error(detail || "Failed to get AI response");
          if (!assistantStarted) {
            setMessages((prev) => [...prev, { role: "assistant", content: "Sorry, I encountered an error. Please try again." }]);
          }
        },
        onDone: () => {
          queryClient.invalidateQueries({ queryKey: ["chatHistory"] });
        },
      });
    } catch {
      toast.error("Failed to get AI response");
      if (!assistantStarted) {
        setMessages((prev) => [...prev, { role: "assistant", content: "Sorry, I encountered an error. Please try again." }]);
      }
    } finally {
      setSending(false);
      setStreaming(false);
    }
  };

  const handleConfirmAction = async () => {
    if (!pendingAction?.action_token || sending) return;
    setSending(true);
    try {
      const { data } = await chatApi.send({ message: "[confirm]", confirm_action: true, action_token: pendingAction.action_token });
      setMessages((prev) => [...prev, { role: "assistant", content: data.response }]);
      setPendingAction(null);
      queryClient.invalidateQueries({ queryKey: ["chatHistory"] });
    } catch (err) {
      const detail = (err as { response?: { data?: { detail?: string } } }).response?.data?.detail;
      toast.error(detail || "Failed to execute action");
    } finally {
      setSending(false);
    }
  };

  const suggestions = [
    "Show me unhealthy pods in production",
    "Why is checkout-service failing?",
    "Scale auth-service to 5 replicas",
    "Generate ingress YAML for my service",
  ];

  return (
    <PageLayout variant="chat">
        <div className="px-6 py-4 border-b border-dark-700/50 bg-dark-900/40 backdrop-blur-sm">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary-500 to-primary-700 flex items-center justify-center">
              <Bot className="w-4.5 h-4.5 text-white" />
            </div>
            <div>
              <h1 className="text-base font-bold text-dark-100">AI Infrastructure Chat</h1>
              <p className="text-xs text-dark-400">Connected to your live K8s clusters</p>
            </div>
          </div>
        </div>

        <div className="flex-1 min-w-0 overflow-y-auto px-6 py-6 space-y-5">
          {messages.length === 0 && (
            <div className="flex flex-col items-center justify-center h-full -mt-10">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary-500/20 to-primary-700/20 border border-primary-500/20 flex items-center justify-center mb-5">
                <Sparkles className="w-7 h-7 text-primary-400" />
              </div>
              <h2 className="text-lg font-semibold text-dark-100 mb-1">How can I help?</h2>
              <p className="text-dark-400 text-sm max-w-md text-center mb-8">
                I have live context of your Kubernetes clusters. Ask me about pods, deployments, or paste logs for analysis.
              </p>
              <div className="grid grid-cols-2 gap-2 max-w-lg w-full">
                {suggestions.map((q) => (
                  <button key={q} onClick={() => setInput(q)}
                    className="text-left text-sm px-4 py-3 bg-dark-800/50 border border-dark-700/40 rounded-xl text-dark-300 hover:text-dark-100 hover:border-dark-600 hover:bg-dark-800 transition-all">
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg, i) => (
            <div key={i} className={`flex gap-3 ${msg.role === "user" ? "justify-end" : ""}`}>
              {msg.role === "assistant" && (
                <div className="w-8 h-8 rounded-lg bg-primary-600/15 border border-primary-600/20 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <Bot className="w-4 h-4 text-primary-400" />
                </div>
              )}
              <div className={`max-w-[70%] min-w-0 break-words rounded-2xl px-4 py-3 ${
                msg.role === "user"
                  ? "bg-primary-600 text-white shadow-lg shadow-primary-600/10"
                  : "bg-dark-800/70 border border-dark-700/40 text-dark-100"
              }`}>
                {msg.role === "assistant" ? (
                  <div className="prose-chat"><ReactMarkdown>{msg.content}</ReactMarkdown></div>
                ) : (
                  <p className="text-sm leading-relaxed">{msg.content}</p>
                )}
              </div>
              {msg.role === "user" && (
                <div className="w-8 h-8 rounded-lg bg-dark-700/60 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <User className="w-4 h-4 text-dark-300" />
                </div>
              )}
            </div>
          ))}

          {streaming && (
            <div className="flex gap-3">
              <div className="w-8 h-8 rounded-lg bg-primary-600/15 border border-primary-600/20 flex items-center justify-center">
                <Bot className="w-4 h-4 text-primary-400" />
              </div>
              <div className="bg-dark-800/70 border border-dark-700/40 rounded-2xl px-5 py-3">
                <div className="flex gap-1.5">
                  <div className="w-2 h-2 bg-primary-400/60 rounded-full animate-bounce" />
                  <div className="w-2 h-2 bg-primary-400/60 rounded-full animate-bounce [animation-delay:0.15s]" />
                  <div className="w-2 h-2 bg-primary-400/60 rounded-full animate-bounce [animation-delay:0.3s]" />
                </div>
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {pendingAction && (
          <div className="px-6 pb-2">
            <div className="max-w-4xl mx-auto card !p-4 border-primary-500/20 bg-primary-600/[0.06]">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2 min-w-0">
                  <ShieldCheck className="w-4 h-4 text-primary-400 flex-shrink-0" />
                  <p className="text-sm font-medium text-dark-100 truncate">Needs confirmation</p>
                </div>
                <button onClick={() => setPendingAction(null)} className="text-dark-500 hover:text-dark-200 p-1.5 rounded-lg hover:bg-dark-800/40">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="mt-3 prose-chat">
                <ReactMarkdown>{pendingAction.plan_md || ""}</ReactMarkdown>
              </div>
              <div className="mt-4 flex gap-2">
                <button onClick={handleConfirmAction} className="btn-primary text-sm">Confirm & Run</button>
                <button onClick={() => setPendingAction(null)} className="btn-secondary text-sm">Cancel</button>
              </div>
            </div>
          </div>
        )}

        <div className="px-6 py-4 border-t border-dark-700/50 bg-dark-900/40 backdrop-blur-sm">
          <div className="flex gap-3 max-w-4xl mx-auto">
            <input type="text" className="input flex-1 !rounded-xl" placeholder="Ask about your infrastructure..."
              value={input} onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && handleSend()} disabled={sending} />
            <button onClick={handleSend} disabled={sending || !input.trim()} className="btn-primary !px-4 !rounded-xl">
              <Send className="w-5 h-5" />
            </button>
          </div>
        </div>
    </PageLayout>
  );
}
