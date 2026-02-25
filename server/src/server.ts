import http from 'http';
import app from './app.js';
import { initSocketServer } from './chat/socket.js';

const PORT = process.env.PORT || 3001;

export const httpServer = http.createServer(app);
initSocketServer(httpServer);

httpServer.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
