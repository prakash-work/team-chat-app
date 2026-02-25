import http from 'http';
import app from './app.js';

const PORT = process.env.PORT || 3001;

export const httpServer = http.createServer(app);

httpServer.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
