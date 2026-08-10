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
import sprintRouter from './sprint.route';
import calendarRouter from './calendar.route';
import wikiRouter from './wiki.route';
import fileRouter from './file.route';
import meetingRouter from './meeting.route';
import { taskTimeLogRouter, workspaceTimeLogRouter } from './timelog.route';
import chatRouter from './chat.route';
import notificationRouter from './notification.route';
import searchRouter from './search.route';
import dashboardRouter from './dashboard.route';
import reportRouter from './report.route';
import aiRouter from './ai.route';
import integrationRouter from './integration.route';
import adminRouter from './admin.route';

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
router.use('/workspaces/:workspaceId/projects/:projectId/sprints', sprintRouter);
router.use('/workspaces/:workspaceId/calendar', calendarRouter);
router.use('/workspaces/:workspaceId/projects/:projectId/wiki', wikiRouter);
router.use('/workspaces/:workspaceId/projects/:projectId/files', fileRouter);
router.use('/workspaces/:workspaceId/meetings', meetingRouter);
router.use('/workspaces/:workspaceId/projects/:projectId/tasks/:taskId/time-logs', taskTimeLogRouter);
router.use('/workspaces/:workspaceId/time-logs', workspaceTimeLogRouter);
router.use('/workspaces/:workspaceId/chat', chatRouter);
router.use('/workspaces/:workspaceId/notifications', notificationRouter);
router.use('/workspaces/:workspaceId/search', searchRouter);
router.use('/workspaces/:workspaceId/dashboard', dashboardRouter);
router.use('/workspaces/:workspaceId/projects/:projectId/reports', reportRouter);
router.use('/workspaces/:workspaceId/ai', aiRouter);
router.use('/integrations', integrationRouter);
router.use('/admin', adminRouter);
router.use('/', roleRouter); // maps /permissions and /roles

export default router;
