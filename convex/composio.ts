import { Composio } from "@composio/convex";
import { components } from "./_generated/api";
import { env } from "./_generated/server";
import { requireUserId } from "./lib";

function callbackOrigins() {
  const origins = ["http://localhost:5173", "http://127.0.0.1:5173"];
  const extra = env.APP_ORIGIN?.trim();
  if (extra) origins.push(extra.replace(/\/$/, ""));
  return origins;
}

export const composio = new Composio(components.composio, {
  identify: async (ctx) => {
    try {
      const userId = await requireUserId(ctx);
      return { userId };
    } catch {
      return null;
    }
  },
  allowedCallbackOrigins: callbackOrigins(),
});

export const {
  createConnectLink,
  syncConnection,
  listConnections,
  disconnectAccount,
} = composio.api();
