import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { APP_DOMAIN, APP_NAME, APP_TAGLINE } from "@/config/brand";

/** Image d'aperçu des liens partagés (LinkedIn, Facebook, WhatsApp, iMessage, X…). */
export const alt = `${APP_NAME} — ${APP_TAGLINE}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpengraphImage() {
  const logo = await readFile(join(process.cwd(), "src/app/icon.svg"), "utf8");
  const logoSrc = `data:image/svg+xml;base64,${Buffer.from(logo).toString("base64")}`;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px 80px",
          background: "linear-gradient(135deg, #0b1f3a 0%, #071427 100%)",
          color: "#ffffff",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
          <img src={logoSrc} width={112} height={112} alt="" />
          <div style={{ fontSize: 96, fontWeight: 700, letterSpacing: -2 }}>{APP_NAME.toLowerCase()}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ fontSize: 60, fontWeight: 700, lineHeight: 1.1, display: "flex", flexWrap: "wrap" }}>
            <span>Votre contenu marketing,&nbsp;</span>
            <span style={{ color: "#19b3a6" }}>créé en quelques minutes.</span>
          </div>
          <div style={{ fontSize: 30, color: "#c9d3e3" }}>
            Idées, textes, visuels et vidéos pour Instagram, TikTok et LinkedIn.
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 26, color: "#7cefe3" }}>
          <span>www.{APP_DOMAIN}</span>
          <span style={{ color: "#8a9bb8" }}>Données hébergées dans l&apos;Union européenne</span>
        </div>
      </div>
    ),
    size,
  );
}
