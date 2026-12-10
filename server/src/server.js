import app from './app.js';
import { env } from './config/env.js';

const server = app.listen(env.port, () => {
  console.log(
    `[ai-newsroom-server] Running in ${env.nodeEnv} mode at http://localhost:${env.port}`
  );
  console.log(`[ai-newsroom-server] Allowed CORS origin: ${env.clientOrigin}`);
});

const shutdown = (signal) => {
  console.log(`[ai-newsroom-server] Received ${signal}. Shutting down gracefully...`);
  server.close(() => {
    process.exit(0);
  });
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
