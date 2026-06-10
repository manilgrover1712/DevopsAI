"use client";

import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { chatApi, ProposedActionFrame } from "@/lib/api";
import { useRequireFeature } from "@/hooks/useRequireFeature";
import { PageLayout } from "@/components/PageLayout";
import { ChatMessage } from "@/components/chat/ChatMessage";
import { ChatInput } from "@/components/chat/ChatInput";
import { ActionConfirmCard } from "@/components/chat/ActionConfirmCard";
import { ConversationPanel } from "@/components/chat/ConversationPanel";
import { useChatSessionStore } from "@/stores/ui";
import { Bot, Sparkles, SquarePen, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import toast from "react-hot-toast";

interface Message {
  id?: number;
  role: "user" | "assistant";
  content: string;
  timestamp?: string;
}

interface PendingAction {
  action_token: string;
  plan_md: string;
  action_type?: string;
}

interface ChatHistoryItem {
  id: number;
  message: string;
  response: string | null;
}

// Bug fix 2: substring-match backend action_type values like "k8s_scale_deployment"
function normalizeActionType(raw?: string): string | undefined {
  if (!raw) return undefined;
  const lower = raw.toLowerCase();
  if (lower.includes("scale")) return "scale";
  if (lower.includes("restart")) return "restart";
  if (lower.includes("log")) return "logs";
  if (lower.includes("list") || lower.includes("get")) return "list";
  if (lower.includes("delete") || lower.includes("remove")) return "delete";
  if (lower.includes("apply") || lower.includes("create")) return "apply";
  return raw;
}

const SUGGESTIONS = [
  "Show me unhealthy pods in production",
  "Why is checkout-service failing?",
  "Scale auth-service to 5 replicas",
  "Generate ingress YAML for my service",
];

export default function ChatPage() {
  const user = useRequireFeature("chat");
  const queryClient = useQueryClient();

  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");

  // Prefill from ?q= (used by "Ask AI" links on incidents/search). window.location
  // instead of useSearchParams keeps this page statically exportable without Suspense.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("q");
    if (q) {
      setInput(q);
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, []);
  const [sending, setSending] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [isPanelOpen, setIsPanelOpen] = useState(true);
  const bottomRef = useRef<HTMLDivElement>(null);

  // Bug fix 1: track whether the user has manually started a new chat,
  // so the history useEffect doesn't repopulate an empty session.
  const historyLoadedRef = useRef(false);

  const { sessions, currentSessionId, addSession, updateSession, setCurrentSession } =
    useChatSessionStore();

  useEffect(() => {
    useChatSessionStore.getState().loadFromStorage();
  }, []);

  const { data: history } = useQuery<ChatHistoryItem[]>({
    queryKey: ["chatHistory"],
    queryFn: () => chatApi.history().then((r) => r.data),
    enabled: !!user,
  });

  // Only load history on the initial mount, not after every refetch.
  useEffect(() => {
    if (history && !historyLoadedRef.current) {
      historyLoadedRef.current = true;
      const msgs: Message[] = [];
      history.forEach((h) => {
        msgs.push({ id: h.id, role: "user", content: h.message });
        if (h.response) msgs.push({ id: h.id, role: "assistant", content: h.response });
      });
      setMessages(msgs);
    }
  }, [history]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = async () => {
    if (!input.trim() || sending) return;
    const userMsg = input.trim();
    const now = new Date().toISOString();
    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: userMsg, timestamp: now }]);
    setSending(true);
    setStreaming(true);

    // Session management — Bug fix 3: read from store state directly to avoid stale snapshot
    const storeState = useChatSessionStore.getState();
    if (!storeState.currentSessionId) {
      addSession({
        id: crypto.randomUUID(),
        firstMessage: userMsg.slice(0, 80),
        timestamp: now,
        messageCount: 1,
      });
    } else {
      const current = storeState.sessions.find((s) => s.id === storeState.currentSessionId);
      updateSession(storeState.currentSessionId, {
        messageCount: (current?.messageCount ?? 0) + 1,
      });
    }

    let assistantStarted = false;
    const appendToken = (content: string) => {
      setStreaming(false);
      setMessages((prev) => {
        if (!assistantStarted) {
          assistantStarted = true;
          return [...prev, { role: "assistant", content, timestamp: new Date().toISOString() }];
        }
        const next = [...prev];
        next[next.length - 1] = {
          ...next[next.length - 1],
          content: next[next.length - 1].content + content,
        };
        return next;
      });
    };

    try {
      await chatApi.stream(userMsg, {
        onToken: appendToken,
        onAction: (frame: ProposedActionFrame) => {
          setStreaming(false);
          setMessages((prev) => [
            ...prev,
            { role: "assistant", content: frame.plan_md, timestamp: new Date().toISOString() },
          ]);
          setPendingAction({
            action_token: frame.action_token,
            plan_md: frame.plan_md,
            action_type: normalizeActionType(frame.action_type),
          });
        },
        onError: (detail) => {
          toast.error(detail || "Failed to get AI response");
          if (!assistantStarted) {
            setMessages((prev) => [
              ...prev,
              {
                role: "assistant",
                content: "Sorry, I encountered an error. Please try again.",
                timestamp: new Date().toISOString(),
              },
            ]);
          }
        },
        onDone: () => {
          queryClient.invalidateQueries({ queryKey: ["chatHistory"] });
        },
      });
    } catch {
      toast.error("Failed to get AI response");
      if (!assistantStarted) {
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: "Sorry, I encountered an error. Please try again.",
            timestamp: new Date().toISOString(),
          },
        ]);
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
      const { data } = await chatApi.send({
        message: "[confirm]",
        confirm_action: true,
        action_token: pendingAction.action_token,
      });
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: data.response, timestamp: new Date().toISOString() },
      ]);
      setPendingAction(null);
      queryClient.invalidateQueries({ queryKey: ["chatHistory"] });
    } catch (err) {
      const detail = (err as { response?: { data?: { detail?: string } } }).response?.data?.detail;
      toast.error(detail || "Failed to execute action");
    } finally {
      setSending(false);
    }
  };

  const handleNewChat = () => {
    setMessages([]);
    setInput("");
    setPendingAction(null);
    setCurrentSession(null);
    // Allow history to be loaded fresh if the user navigates away and back
    historyLoadedRef.current = false;
  };

  const handleSelectSession = (id: string) => {
    setCurrentSession(id);
  };

  const userInitial = user?.username?.charAt(0).toUpperCase() ?? "U";
  // Show thinking dots only while waiting for the first token
  const showThinkingDots =
    streaming &&
    (messages.length === 0 || messages[messages.length - 1]?.role === "user");

  return (
    <PageLayout variant="chat">
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Conversation history panel */}
        {isPanelOpen && (
          <ConversationPanel
            sessions={sessions}
            currentSessionId={currentSessionId}
            onNewChat={handleNewChat}
            onSelectSession={handleSelectSession}
          />
        )}

        {/* Main chat column */}
        <div className="flex flex-col flex-1 min-w-0">

          {/* Header */}
          <div className="flex items-center justify-between px-6 py-3.5 border-b border-dark-700/50 bg-dark-900/40 backdrop-blur-sm flex-shrink-0">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setIsPanelOpen(!isPanelOpen)}
                className="p-1.5 text-dark-500 hover:text-dark-200 rounded-lg hover:bg-dark-800/40 transition-all"
                title={isPanelOpen ? "Hide history" : "Show history"}
              >
                {isPanelOpen
                  ? <PanelLeftClose className="w-4 h-4" />
                  : <PanelLeftOpen className="w-4 h-4" />}
              </button>
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-primary-500 to-primary-700 flex items-center justify-center shadow-md shadow-primary-600/20">
                <Bot className="w-4 h-4 text-white" />
              </div>
              <div>
                <h1 className="text-sm font-bold text-dark-100">OpsPilot AI</h1>
                <p className="text-[11px] text-dark-400">Infrastructure Assistant</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {streaming ? (
                <span className="flex items-center gap-1.5 text-[11px] text-primary-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-primary-400 animate-pulse" />
                  Thinking…
                </span>
              ) : (
                <span className="flex items-center gap-1.5 text-[11px] text-success">
                  <span className="w-1.5 h-1.5 rounded-full bg-success" />
                  Ready
                </span>
              )}
              <span className="badge badge-purple text-[10px]">phi3:mini</span>
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={handleNewChat}
                  className="p-1.5 text-dark-500 hover:text-dark-200 rounded-lg hover:bg-dark-800/40 transition-all"
                  title="New chat"
                >
                  <SquarePen className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Messages area */}
          <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6 min-h-0">
            {messages.length === 0 && !streaming && (
              <div className="flex flex-col items-center justify-center h-full -mt-12">
                <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-primary-500/15 to-primary-700/15 border border-primary-500/15 flex items-center justify-center mb-6 shadow-lg shadow-primary-600/10">
                  <Sparkles className="w-8 h-8 text-primary-400" />
                </div>
                <h2 className="text-xl font-bold text-dark-100 mb-2">How can I help?</h2>
                <p className="text-dark-400 text-sm max-w-sm text-center mb-10 leading-relaxed">
                  Connected to your live Kubernetes clusters. Ask about pods, deployments, or analyze logs.
                </p>
              </div>
            )}

            {messages.map((msg, i) => (
              <ChatMessage
                key={i}
                role={msg.role}
                content={msg.content}
                timestamp={msg.timestamp}
                isStreaming={
                  streaming &&
                  !showThinkingDots &&
                  i === messages.length - 1 &&
                  msg.role === "assistant"
                }
                userInitial={userInitial}
              />
            ))}

            {/* Thinking dots — shown before first assistant token arrives */}
            {showThinkingDots && (
              <div className="flex gap-3">
                <div className="w-8 h-8 rounded-xl bg-primary-600/15 border border-primary-600/25 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <Bot className="w-4 h-4 text-primary-400" />
                </div>
                <div className="bg-dark-800/70 border border-dark-700/40 rounded-2xl rounded-tl-md px-5 py-3.5">
                  <div className="flex gap-1.5 items-center">
                    <div className="w-2 h-2 bg-primary-400/60 rounded-full animate-bounce" />
                    <div className="w-2 h-2 bg-primary-400/60 rounded-full animate-bounce [animation-delay:0.15s]" />
                    <div className="w-2 h-2 bg-primary-400/60 rounded-full animate-bounce [animation-delay:0.3s]" />
                  </div>
                </div>
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          {/* Action confirmation card */}
          {pendingAction && (
            <ActionConfirmCard
              planMarkdown={pendingAction.plan_md}
              actionType={pendingAction.action_type}
              onConfirm={handleConfirmAction}
              onCancel={() => setPendingAction(null)}
              isConfirming={sending}
            />
          )}

          {/* Input area */}
          <div className="px-6 py-4 border-t border-dark-700/50 bg-dark-900/40 backdrop-blur-sm flex-shrink-0">
            <div className="max-w-4xl mx-auto">
              <ChatInput
                value={input}
                onChange={setInput}
                onSend={handleSend}
                disabled={sending || streaming}
                suggestedPrompts={messages.length === 0 ? SUGGESTIONS : []}
                onPromptSelect={(p) => setInput(p)}
                placeholder="Ask about your Kubernetes clusters, logs, or incidents…"
                modelName="phi3:mini"
              />
            </div>
          </div>
        </div>
      </div>
    </PageLayout>
  );
}
