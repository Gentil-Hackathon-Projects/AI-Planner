# AI_Planner

Browser floor planner for [Build Break](https://buildbreak.sh). Draw a home in 2D, walk it in 3D, and change the live plan by voice. Signed-in projects, design versions, and voice history stay on Convex. A share link opens the plan read-only.

The homepage requires a Convex account. AWS Bedrock and Composio are optional: without them, a local planner still applies simple voice commands. A `?share=` link still opens a plan read-only.

## Try it

```bash
npm ci
npx convex dev
```

In a second terminal:

```bash
npm run dev:frontend
```

Open [http://localhost:5173](http://localhost:5173). `npx convex dev` writes `VITE_CONVEX_URL` into `.env.local`.

Or start both together after Convex is already configured:

```bash
npm run dev
```

Then:

1. Create an account or sign in, then pick a layout or start from a blank plan.
2. Draw walls, place doors and windows, and drop furniture on the plan.
3. Switch to 3D, then walk the rooms (WASD, mouse look, `E` opens doors).
4. Tap the microphone and say something like “add a toilet” or “furnish the living room”. You can also type the same instruction.
5. Save versions and copy a `?share=` link from the account panel. Use “Forgot password” on the sign-in screen if you need a reset.

## What you can do

- Edit a scaled 2D plan (millimetres) with undo, snap, and presets from one to four bedrooms.
- See the same plan in Three.js, change materials and lighting, and walk through it.
- Dictate or type changes. Live speech is transcribed locally with Moonshine, and the planner updates the open plan.
- Hear a short spoken reply in the current interface language.
- Sign in, create an account, change a password, or reset a forgotten password through Convex Auth. The homepage stays closed until you are signed in. The latest plan syncs to Convex; IndexedDB remains the offline cache.
- Save and restore design versions, and keep the recent voice transcript with the project.
- Share a read-only link. Visitors can look, not edit.
- Export a PNG, a construction drawing, or the project JSON locally.
- Connect Google Drive, Dropbox, OneDrive, Gmail, or Google Sheets and send the plan or a cost estimate there. This path needs a Composio key on the Convex deployment.

The interface is English only for now.

## Stack

| Piece | Role |
| --- | --- |
| Vue 3 + Vite | Editor UI |
| SVG plan engine | Walls, openings, furniture, history |
| Three.js | 3D scene and walk mode |
| Convex | Projects, versions, voice turns, realtime queries |
| Convex Auth | Email and password accounts |
| Composio | Optional cloud export |
| Amazon Bedrock | GPT-6 Luna, when AWS credentials are present |
| Whisper (`Xenova/whisper-small`) | Local speech-to-text in the dev server |

The build log for judges is [`hackathon.md`](hackathon.md).

## Configuration

Copy `.env.example` to `.env`. Leave the secrets empty to run the local planner.

| Variable | Where | What it does |
| --- | --- | --- |
| `VITE_CONVEX_URL` | `.env.local`, written by `npx convex dev` | Connects the editor to Convex |
| `AWS_REGION` | `.env` | Bedrock region, default `us-east-1` |
| `BEDROCK_MODEL_ID` | `.env` | Default `us.openai.gpt-6-sol` |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, or `AWS_BEARER_TOKEN_BEDROCK` | `.env` | Turns on Bedrock. Never commit these |
| `AI_ALLOW_LOCAL_FALLBACK` | `.env` | `1` keeps the local planner when Bedrock is missing or fails |
| `WHISPER_MODEL` | `.env` | Optional quality override, default `Xenova/whisper-small` |
| `WHISPER_LIVE_MODEL` | `.env` | Optional live dictation override. Default is Moonshine tiny French/English |
| `COMPOSIO_API_KEY` | Convex deployment | Enables cloud export |
| `APP_ORIGIN` | Convex deployment | Extra OAuth callback origin for production |

Set Convex secrets with the CLI, not in the Vite env:

```bash
npx convex env set COMPOSIO_API_KEY <your-composio-project-key>
npx convex env set APP_ORIGIN https://your-app.example
```

The first voice request downloads the live Moonshine models into the local Hugging Face cache. Dictation needs a browser that can use the microphone and an audio worklet.

## Scripts

```bash
npm run dev              # Convex dev + Vite
npm run dev:frontend     # Vite only
npm run build            # static build in dist/
npm run preview          # preview the build, AI routes included
npm run test:architecture
npm run test:ai
npm run test:i18n
```

## Layout

```text
src/editor/        2D plan, commands, and history
src/scenes/        Three.js renderer and walk mode
src/components/    Toolbar, account, and voice assistant
src/ai/            Plan tools, local planner, speech capture
src/services/      IndexedDB, Convex sync, Composio export
src/i18n/          English catalog
convex/            Schema, auth, projects, versions, voice, export
server/            /api/ai command, status, and transcription
tests/             Node tests for the editor and the planner
```

## Attribution

The 2D/3D editor started from the open FloorPlan 3D work described in `docs/readme/`. AI_Planner adds the voice planner, Convex accounts, cloud save, share links, and Composio export. Third-party packages and imported 3D models keep their own licenses.

## License

[MIT](LICENSE).
