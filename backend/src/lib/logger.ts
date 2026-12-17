import pino from "pino";

export const logger = pino({
  level: process.env.NODE_ENV === "test" ? "silent" : "info",
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "req.body.password",
      "req.body.temporaryPassword",
      "req.body.phone",
      "req.body.rawToken",
      "req.body.qrToken",
      "req.body.qrPayload",
    ],
    censor: "[REDACTED]",
  },
});
