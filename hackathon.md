# Hackathon log

- **Project:** AI_Planner
- **Event:** Build Break
- **What it does:** Browser 2D/3D floor planner that lets you draw rooms and furniture, edit the live plan by voice, and save signed-in projects to Convex with versions, voice history, and a read-only share link.
- **Live app:** not deployed
- **Repo:** none
- **Frontend:** not deployed
- **Convex deployment:** not deployed
- **Components:** @convex-dev/auth, @composio/convex
- **Partner stack:** convex, composio
- **Convex features:** schema, tables, indexes, queries, mutations, actions, realtime queries
- **Auth:** Convex Auth
- **AI models:** us.openai.gpt-6-luna
- **Started:** 2026-12-22T06:32:36Z
- **Last updated:** 2026-12-22T09:36:44Z

## Partner evidence

- **Convex:** schema, owner-scoped project/version/voice queries and mutations, public share query, Convex Auth password accounts (`convex/schema.ts`, `convex/projects.ts`, `convex/versions.ts`, `convex/voiceTurns.ts`, `convex/auth.ts`, `convex/convex.config.ts`, `src/convex/client.js`)
- **Composio:** optional cloud export through the registered Convex component; runtime calls need `COMPOSIO_API_KEY` on the Convex deployment (`convex/convex.config.ts`, `convex/composio.ts`, `convex/cloudExport.ts`, `src/services/composioCloud.js`)

## Log

### before Build Break
This folder has no Git history, so original commit dates cannot be confirmed. Local file times are weaker evidence and all fall on 2026-12-22. The checked-in docs describe an existing FloorPlan 3D editor: Vue 3, SVG plan editing, Three.js 3D and walk mode, layout presets, furniture, local project storage, and a 20-language UI (`src/editor/planEditor.js`, `src/scenes/threeScene.js`, `src/services/projectStorage.js`, `docs/readme/README.md`). Core editor files share a local copy time of 2026-12-22 08:32 CAT.

### 2026-12-22
Added a voice assistant that listens in the browser, edits the live plan, and speaks a short reply. Commands go through `/api/ai`; when Bedrock credentials are present the server calls `us.openai.gpt-6.3-astra` (or `global.openai.gpt-6.3-astra` outside us/ca regions), otherwise a local planner applies the same plan tools (`src/components/AiAssistant.vue`, `src/ai/client.js`, `src/ai/speech.js`, `server/aiApi.js`, `server/bedrockAi.js`, `vite.config.js`). No Git, so this entry is dated from local file times on 2026-12-22.

### 2026-12-22 - working tree
Added Convex accounts, cloud project save, design versions, voice history, and a read-only `?share=` view. The Vue editor still draws locally; signed-in saves go to Convex, and IndexedDB remains the offline cache (`convex/schema.ts`, `convex/projects.ts`, `convex/versions.ts`, `convex/voiceTurns.ts`, `src/convex/client.js`, `src/services/cloudSync.js`, `src/components/AccountPanel.vue`). Local verification covered sign-in, cloud reload after clearing the browser cache, version save/restore, a stored voice turn, and a signed-out share link that blocked editing. Current Bedrock default in code is `us.openai.gpt-6-luna`. No Git, so this entry is dated from local file times on 2026-12-22.
