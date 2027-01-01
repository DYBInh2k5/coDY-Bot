import { createAppServer } from '../src/server/app.js';

const { server } = createAppServer();

export default function handler(req, res) {
  server.emit('request', req, res);
}
