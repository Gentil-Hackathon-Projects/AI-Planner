import { loadProjectEnv } from './loadEnv.js';
import { handleAiRequest } from './aiApi.js';
import { warmupTranscriber } from './transcribe.js';

export function aiApiPlugin() {
  return {
    name: 'ai-api',
    configureServer(server) {
      loadProjectEnv(server.config.root);
      if (process.env.WHISPER_WARMUP !== '0') {
        warmupTranscriber().catch(error => {
          server.config.logger.warn(`Whisper warmup skipped: ${error.message || error}`);
        });
      }
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/ai')) return next();
        const handled = await handleAiRequest(req, res);
        if (!handled) next();
      });
    },
    configurePreviewServer(server) {
      loadProjectEnv(server.config.root);
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/ai')) return next();
        const handled = await handleAiRequest(req, res);
        if (!handled) next();
      });
    },
  };
}
