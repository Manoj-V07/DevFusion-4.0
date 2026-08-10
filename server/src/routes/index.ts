import { Router } from 'express';
import healthRouter from './health.route';

const router = Router();

// Register all modular routers here
router.use('/', healthRouter);

export default router;
