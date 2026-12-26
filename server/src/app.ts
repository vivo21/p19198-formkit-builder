import express from "express";
import { formsRouter } from "./routes/forms";
import { submissionsRouter } from "./routes/submissions";

export function createApp() {
  const app = express();
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/healthz", (_req, res) => res.json({ ok: true }));
  app.use(formsRouter);
  app.use(submissionsRouter);

  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error("[formkit] unhandled:", err.message);
    res.status(500).json({ error: "internal_error" });
  });
  return app;
}
