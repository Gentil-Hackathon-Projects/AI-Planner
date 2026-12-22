/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as auth from "../auth.js";
import type * as cloudExport from "../cloudExport.js";
import type * as composio from "../composio.js";
import type * as lib from "../lib.js";
import type * as passwordReset from "../passwordReset.js";
import type * as projects from "../projects.js";
import type * as users from "../users.js";
import type * as versions from "../versions.js";
import type * as voiceTurns from "../voiceTurns.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  auth: typeof auth;
  cloudExport: typeof cloudExport;
  composio: typeof composio;
  lib: typeof lib;
  passwordReset: typeof passwordReset;
  projects: typeof projects;
  users: typeof users;
  versions: typeof versions;
  voiceTurns: typeof voiceTurns;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  auth: import("@convex-dev/auth/_generated/component.js").ComponentApi<"auth">;
  authPassword: import("@convex-dev/auth/components/password/_generated/component.js").ComponentApi<"authPassword">;
  authUsername: import("@convex-dev/auth/components/username/_generated/component.js").ComponentApi<"authUsername">;
  composio: import("@composio/convex/_generated/component.js").ComponentApi<"composio">;
};
