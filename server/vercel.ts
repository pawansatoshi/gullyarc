import type { IncomingMessage, ServerResponse } from "node:http";
import { nodeHandler } from "./node-adapter";

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  await nodeHandler(req, res);
}
