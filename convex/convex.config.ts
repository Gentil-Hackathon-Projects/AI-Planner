import { defineApp } from "convex/server";
import { v } from "convex/values";
import auth from "@convex-dev/auth/convex.config.js";
import authPassword from "@convex-dev/auth/components/password/convex.config.js";
import authUsername from "@convex-dev/auth/components/username/convex.config.js";
import composio from "@composio/convex/convex.config";

const app = defineApp({
  env: {
    COMPOSIO_API_KEY: v.optional(v.string()),
    APP_ORIGIN: v.optional(v.string()),
  },
});

app.use(auth);
app.use(authPassword);
app.use(authUsername);
app.use(composio);

export default app;
