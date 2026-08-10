import { Router } from 'express';
import healthRouter from './health.route';
import authRouter from './auth.route';
import workspaceRouter from './workspace.route';
import orgRouter from './org.route';
import roleRouter from './role.route';

const router = Router();

// Register all modular routers here
router.use('/', healthRouter);
router.use('/auth', authRouter);
router.use('/workspaces', workspaceRouter);
router.use('/organizations', orgRouter);
router.use('/', roleRouter); // maps /permissions and /roles

export default router;
