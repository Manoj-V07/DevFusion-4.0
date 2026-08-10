import { Router, Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { ApiResponse } from '../utils/apiResponse';

const router = Router();

const getMongoStatus = (state: number): string => {
  switch (state) {
    case 0:
      return 'disconnected';
    case 1:
      return 'connected';
    case 2:
      return 'connecting';
    case 3:
      return 'disconnecting';
    default:
      return 'unknown';
  }
};

/**
 * @openapi
 * /api/v1/health:
 *   get:
 *     summary: Get system health status
 *     description: Retrieve uptime, memory usage, environment, and MongoDB database connectivity details.
 *     tags:
 *       - System
 *     responses:
 *       200:
 *         description: System is healthy and running.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: System is healthy
 *                 data:
 *                   type: object
 *                   properties:
 *                     status:
 *                       type: string
 *                       example: UP
 *                     uptime:
 *                       type: number
 *                       example: 12.34
 *                     nodeVersion:
 *                       type: string
 *                       example: v20.0.0
 *                     memoryUsage:
 *                       type: object
 *                       properties:
 *                         rss:
 *                           type: string
 *                           example: 45.2 MB
 *                     database:
 *                       type: object
 *                       properties:
 *                         status:
 *                           type: string
 *                           example: connected
 */
router.get('/health', (req: Request, res: Response, next: NextFunction) => {
  const readyState = mongoose.connection.readyState;
  const mongoStatus = getMongoStatus(readyState);

  const memory = process.memoryUsage();
  const healthData = {
    status: 'UP',
    uptime: process.uptime(),
    nodeVersion: process.version,
    env: process.env.NODE_ENV || 'development',
    memoryUsage: {
      rss: `${(memory.rss / 1024 / 1024).toFixed(2)} MB`,
      heapTotal: `${(memory.heapTotal / 1024 / 1024).toFixed(2)} MB`,
      heapUsed: `${(memory.heapUsed / 1024 / 1024).toFixed(2)} MB`,
    },
    database: {
      status: mongoStatus,
      isConnected: readyState === 1,
    },
  };

  if (readyState !== 1) {
    return ApiResponse.error(res, 'Database connection is unhealthy', 503, healthData);
  }

  return ApiResponse.success(res, healthData, 'System is healthy');
});

export default router;
