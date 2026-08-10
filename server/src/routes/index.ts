import { Router } from 'express';
import healthRouter from './health.route';
import authRouter from './auth.route';
import workspaceRouter from './workspace.route';
import orgRouter from './org.route';
import roleRouter from './role.route';
import projectRouter from './project.route';
import activityRouter from './activity.route';
import labelRouter from './label.route';
import taskRouter from './task.route';

const router = Router();

// Register all modular routers here
router.use('/', healthRouter);
router.use('/auth', authRouter);
router.use('/workspaces', workspaceRouter);
router.use('/organizations', orgRouter);
router.use('/workspaces/:workspaceId/projects', projectRouter);
router.use('/workspaces/:workspaceId/activities', activityRouter);
router.use('/workspaces/:workspaceId/labels', labelRouter);
router.use('/workspaces/:workspaceId/projects/:projectId/tasks', taskRouter);
router.use('/', roleRouter); // maps /permissions and /roles

export default router;
