import "server-only";
import pino from "pino";

/**
 * Journal applicatif structuré (JSON).
 * Les champs sensibles sont masqués automatiquement.
 */
export const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  base: { service: "web" },
  redact: {
    paths: [
      "password",
      "*.password",
      "token",
      "*.token",
      "authorization",
      "*.authorization",
      "headers.cookie",
      "email",
      "*.email",
    ],
    censor: "[masqué]",
  },
});
