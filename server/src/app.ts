import express, { Application, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env';
import { logger } from './config/logger';
import { rateLimiter } from './middlewares/rateLimit.middleware';
import { errorHandler } from './middlewares/error.middleware';
import { sanitizeMiddleware } from './middlewares/sanitize.middleware';
import apiRouter from './routes';
import { swaggerSpec } from './docs/swagger';
import { AppError } from './utils/appError';

const app: Application = express();

// Security Middlewares
app.use(helmet());
app.use(
  cors({
    origin: env.CORS_ORIGIN === '*' ? '*' : env.CORS_ORIGIN.split(','),
    credentials: true,
  })
);

// Apply Rate Limiter to all requests
app.use(rateLimiter);

// Request Parsing
app.use(express.json());
app.use(sanitizeMiddleware);
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// HTTP Logger via Morgan streamed to Winston
const morganFormat = env.NODE_ENV === 'production' ? 'combined' : 'dev';
app.use(
  morgan(morganFormat, {
    stream: {
      write: (message: string) => logger.http(message.trim()),
    },
  })
);

// Swagger Documentation API
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

// Root API V1 Router
app.use('/api/v1', apiRouter);

// Catch 404 and forward to error handler
app.use((req: Request, res: Response, next: NextFunction) => {
  next(new AppError(`Path ${req.originalUrl} not found`, 404));
});

// Centralized Global Error Handler
app.use(errorHandler);

export default app;
