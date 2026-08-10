import { Router } from 'express';
import healthRouter from './health.route';
import authRouter from './auth.route';
import workspaceRouter from './workspace.route';

const router = Router();

// Register all modular routers here
router.use('/', healthRouter);
router.use('/auth', authRouter);
router.use('/', workspaceRouter); // Register workspace actions under root or v1 path

export default router;
