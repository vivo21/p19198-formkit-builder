import { createApp } from "./app";
import { PORT } from "./config";

const app = createApp();
const server = app.listen(PORT, "127.0.0.1", () => {
  console.log(`[formkit] server on http://127.0.0.1:${PORT}`);
});

async function shutdown() {
  server.close(() => process.exit(0));
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
