/** Local API server for development (Vite proxies /api here). Loads .env via Bun. */
import { createServer } from "node:http";
import { nodeHandler } from "../server/node-adapter";

const port = Number(process.env.API_PORT ?? 3001);
createServer((req, res) => {
  void nodeHandler(req, res).catch((e) => {
    console.error(e);
    res.statusCode = 500;
    res.end("{}");
  });
}).listen(port, () => console.log(`dev API on :${port}`));
