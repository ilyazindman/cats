import { createServer, loadEnv } from 'vite';
import sightings from '../api/sightings.js';

Object.assign(process.env, loadEnv('development', process.cwd(), ''));
const server = await createServer({
  server: { host: '127.0.0.1' },
  plugins: [{
    name: 'local-sightings-api',
    configureServer(vite) {
      vite.middlewares.use('/api/sightings', (req, res) => sightings(req, res));
    },
  }],
});
await server.listen();
server.printUrls();
