"use client";

import { useEffect, useRef, useState } from "react";
import { X, RefreshCw, Terminal as TerminalIcon, ChevronDown } from "lucide-react";
import { k8sApi } from "@/lib/api";
import { cn } from "@/lib/utils";

interface ContainerInfo {
  name: string;
}

interface PodShellPanelProps {
  pod: {
    name: string;
    containers?: ContainerInfo[];
  };
  cluster: string;
  namespace: string;
  onClose: () => void;
}

export default function PodShellPanel({ pod, cluster, namespace, onClose }: PodShellPanelProps) {
  const termRef = useRef<HTMLDivElement>(null);
  const termInstance = useRef<import("xterm").Terminal | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const [container, setContainer] = useState<string>(pod.containers?.[0]?.name ?? "");
  const [connected, setConnected] = useState(false);

  const containers = pod.containers ?? [];

  function connect(containerName: string) {
    // Tear down any existing session
    wsRef.current?.close();
    termInstance.current?.clear();

    const term = termInstance.current;
    if (!term) return;

    const url = k8sApi.podExecWsUrl(pod.name, namespace, cluster, containerName || undefined);
    const ws = new WebSocket(url);
    wsRef.current = ws;

    term.write("\r\n\x1b[90mConnecting to " + pod.name + "…\x1b[0m\r\n");

    ws.onopen = () => {
      setConnected(true);
      term.write("\r\x1b[K"); // clear the connecting line
    };

    ws.onmessage = (e) => {
      if (typeof e.data === "string") {
        term.write(e.data);
      }
    };

    ws.onerror = () => {
      term.write("\r\n\x1b[31mWebSocket error — is the backend running?\x1b[0m\r\n");
      setConnected(false);
    };

    ws.onclose = (e) => {
      setConnected(false);
      if (e.code !== 1000) {
        term.write(`\r\n\x1b[33m[Session closed — code ${e.code}]\x1b[0m\r\n`);
      }
    };

    term.onData((data) => {
      if (ws.readyState === WebSocket.OPEN) ws.send(data);
    });
  }

  useEffect(() => {
    let cleanup: (() => void) | null = null;

    (async () => {
      const { Terminal } = await import("xterm");
      const { FitAddon } = await import("xterm-addon-fit");

      if (!termRef.current) return;

      // Inject xterm CSS once if not already present
      if (!document.getElementById("xterm-css")) {
        const link = document.createElement("link");
        link.id = "xterm-css";
        link.rel = "stylesheet";
        link.href = "/_next/static/xterm.css";
        // Fallback: load directly from node_modules path via Next.js static serving
        // We inline the essential rules instead to avoid path issues
        const style = document.createElement("style");
        style.id = "xterm-css";
        style.textContent = `
          .xterm { font-feature-settings: "liga" 0; position: relative; user-select: none; -ms-user-select: none; -webkit-user-select: none; }
          .xterm.focus, .xterm:focus { outline: none; }
          .xterm .xterm-helpers { position: absolute; top: 0; z-index: 5; }
          .xterm .xterm-helper-textarea { padding: 0; border: 0; width: 0; height: 0; z-index: -5; white-space: nowrap; overflow: hidden; resize: none; }
          .xterm .composition-view { background: #000; color: #FFF; display: none; position: absolute; white-space: nowrap; z-index: 1; }
          .xterm .composition-view.active { display: block; }
          .xterm .xterm-viewport { background-color: #000; overflow-y: scroll; cursor: default; position: absolute; right: 0; left: 0; top: 0; bottom: 0; }
          .xterm .xterm-screen { position: relative; }
          .xterm .xterm-screen canvas { position: absolute; left: 0; top: 0; }
          .xterm .xterm-scroll-area { visibility: hidden; }
          .xterm-char-measure-element { display: inline-block; visibility: hidden; position: absolute; top: 0; left: -9999em; line-height: normal; }
          .xterm.enable-mouse-events { cursor: default; }
          .xterm.xterm-cursor-pointer, .xterm .xterm-cursor-pointer { cursor: pointer; }
          .xterm.column-select.enable-mouse-events { cursor: crosshair; }
          .xterm.focus .xterm-cursor-layer .xterm-cursor.xterm-cursor-blink { animation: xterm-cursor-blink 1s step-start infinite; }
          @keyframes xterm-cursor-blink { 50% { visibility: hidden; } }
          .xterm .xterm-cursor-layer { z-index: 2; }
          .xterm-accessibility, .xterm-message { position: absolute; left: 0; top: 0; bottom: 0; z-index: 10; color: transparent; pointer-events: none; }
          .xterm-accessibility-tree *:not(ul) { user-select: text; white-space: pre; }
          .xterm .live-region { position: absolute; left: -9999px; width: 1px; height: 1px; overflow: hidden; }
          .xterm-dim { opacity: 0.5; }
          .xterm-underline-1 { text-decoration: underline; }
          .xterm-strikethrough { text-decoration: line-through; }
          .xterm-screen .xterm-decoration-container .xterm-decoration { z-index: 6; position: absolute; }
          .xterm-decoration-overview-ruler { z-index: 7; position: absolute; top: 0; right: 0; pointer-events: none; }
          .xterm-mouse-layer { z-index: 8; position: absolute; inset: 0; pointer-events: none; }
        `;
        document.head.appendChild(style);
      }

      const term = new Terminal({
        cursorBlink: true,
        fontSize: 12,
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
        theme: {
          background: "#0a0a0f",
          foreground: "#d4d4d4",
          cursor: "#7c3aed",
          selectionBackground: "#7c3aed44",
        },
        scrollback: 3000,
      });

      const fitAddon = new FitAddon();
      term.loadAddon(fitAddon);
      term.open(termRef.current);
      fitAddon.fit();

      termInstance.current = term;

      // Resize observer
      const observer = new ResizeObserver(() => {
        try { fitAddon.fit(); } catch { /* ignore */ }
      });
      observer.observe(termRef.current);

      connect(container);

      cleanup = () => {
        observer.disconnect();
        wsRef.current?.close();
        term.dispose();
        termInstance.current = null;
      };
    })();

    return () => cleanup?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Run only once on mount

  function handleContainerChange(newContainer: string) {
    setContainer(newContainer);
    connect(newContainer);
  }

  function handleReconnect() {
    connect(container);
  }

  return (
    <div className="fixed bottom-0 left-0 right-0 z-40 bg-[#0a0a0f] border-t border-dark-700/60 flex flex-col"
         style={{ height: "320px" }}>
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-dark-700/40 flex-shrink-0">
        <div className="flex items-center gap-3">
          <TerminalIcon className="w-4 h-4 text-primary-400" />
          <span className="text-sm font-mono text-dark-100">{pod.name}</span>
          <span className={cn("w-2 h-2 rounded-full", connected ? "bg-success" : "bg-danger animate-pulse")} />

          {containers.length > 1 && (
            <div className="relative flex items-center">
              <select
                value={container}
                onChange={(e) => handleContainerChange(e.target.value)}
                className="bg-dark-800/60 border border-dark-700/40 rounded-lg text-xs text-dark-200 px-2 py-1 pr-6 appearance-none cursor-pointer"
              >
                {containers.map((c) => (
                  <option key={c.name} value={c.name}>{c.name}</option>
                ))}
              </select>
              <ChevronDown className="absolute right-1 top-1/2 -translate-y-1/2 w-3 h-3 text-dark-400 pointer-events-none" />
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleReconnect}
            className="btn-secondary !py-1 !px-2.5 text-xs flex items-center gap-1.5"
          >
            <RefreshCw className="w-3 h-3" /> Reconnect
          </button>
          <button
            onClick={onClose}
            className="text-dark-500 hover:text-dark-200 p-1 rounded-lg hover:bg-dark-800/40"
            aria-label="Close terminal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Terminal area */}
      <div ref={termRef} className="flex-1 overflow-hidden px-2 py-1" />
    </div>
  );
}
