import { buildApp } from './app.js';
import { loadConfig } from './config.js';

const config = loadConfig();
const { http } = await buildApp(config);

const shutdown = async (signal: string) => {
  http.log.info({ signal }, 'shutting down');
  await http.close();
  process.exit(0);
};
process.once('SIGINT', () => void shutdown('SIGINT'));
process.once('SIGTERM', () => void shutdown('SIGTERM'));

try {
  await http.listen({ host: config.HOST, port: config.PORT });
} catch (error) {
  http.log.error(error);
  process.exit(1);
}
