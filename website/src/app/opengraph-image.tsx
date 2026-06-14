import { ImageResponse } from "next/og";
import { siteConfig } from "@/content/site";

export const runtime = "edge";
export const alt = `${siteConfig.name} — ${siteConfig.tagline}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OgImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "linear-gradient(135deg, #121212 0%, #0A0A0A 100%)",
          padding: "72px",
          fontFamily: "sans-serif",
        }}
      >
        {/* glow */}
        <div
          style={{
            position: "absolute",
            top: -180,
            left: 320,
            width: 560,
            height: 560,
            borderRadius: "9999px",
            background: "radial-gradient(circle, rgba(99,102,241,0.35), transparent 70%)",
            display: "flex",
          }}
        />
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div
            style={{
              width: 64,
              height: 64,
              borderRadius: 18,
              background: "linear-gradient(135deg, #6366F1, #4338CA)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 36,
            }}
          >
            🤖
          </div>
          <div style={{ display: "flex", fontSize: 34, fontWeight: 600, color: "#EDEDED" }}>
            {siteConfig.shortName}
            <span style={{ color: "#818CF8" }}>&nbsp;AI</span>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <div
            style={{
              fontSize: 68,
              fontWeight: 700,
              color: "#FAFAFA",
              letterSpacing: "-0.03em",
              lineHeight: 1.05,
              maxWidth: 920,
              display: "flex",
            }}
          >
            Your AI copilot for DevOps
          </div>
          <div style={{ fontSize: 30, color: "#8A8A8A", maxWidth: 880, display: "flex" }}>
            Chat with your clusters and cloud. Take real, audited action — safely.
          </div>
        </div>

        <div style={{ display: "flex", gap: 28, fontSize: 24, color: "#6E6E6E" }}>
          <span>Kubernetes</span>
          <span>·</span>
          <span>AWS</span>
          <span>·</span>
          <span>Local LLM via Ollama</span>
        </div>
      </div>
    ),
    { ...size },
  );
}
