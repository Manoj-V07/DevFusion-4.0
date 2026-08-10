import app from './app';
import { env } from './config/env';
import { connectDatabase } from './config/db';
import { logger } from './config/logger';
import { Server as SocketServer } from 'socket.io';
import { initSocketServer } from './config/socket';

// Uncaught Exception handling
process.on('uncaughtException', (err: Error) => {
  logger.error(`🔥 Uncaught Exception! Shutting down... ${err.name}: ${err.message}`);
  logger.error(err.stack || '');
  process.exit(1);
});

const startServer = async () => {
  // Connect to Database
  await connectDatabase();

  const server = app.listen(env.PORT, () => {
    logger.info(`🚀 Server running in [${env.NODE_ENV}] mode on port ${env.PORT}`);
    logger.info(`📖 Swagger API documentation available at http://localhost:${env.PORT}/api-docs`);
  });

  // Initialize Socket.IO Server
  const io = new SocketServer(server, {
    cors: {
      origin: env.CORS_ORIGIN === '*' ? '*' : env.CORS_ORIGIN.split(','),
      credentials: true,
    },
  });
  initSocketServer(io);
  logger.info(`⚡ Socket.IO server initialized successfully`);

  // Unhandled Rejection handling
  process.on('unhandledRejection', (err: any) => {
    logger.error(`🔥 Unhandled Rejection! Shutting down server... ${err?.name || 'Error'}: ${err?.message || err}`);
    if (err?.stack) {
      logger.error(err.stack);
    }
    server.close(() => {
      process.exit(1);
    });
  });
};

startServer().catch((error) => {
  logger.error(`Fatal server startup error: ${error.message}`);
  process.exit(1);
});
