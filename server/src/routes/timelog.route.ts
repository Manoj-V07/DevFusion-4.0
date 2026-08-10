import { Router } from 'express';
import {
  startTimeLog,
  stopTimeLog,
  logTimeManually,
  getTaskTimeLogs,
  getTimeLogReport,
} from '../controllers/timelog.controller';
import { requireAuth, requireWorkspaceMember, requireProjectMember } from '../middlewares/auth.middleware';

// 1. Task-Level Router (requires project membership checks)
const taskRouter = Router({ mergeParams: true });
taskRouter.use(requireAuth);
taskRouter.use(requireWorkspaceMember);
taskRouter.use(requireProjectMember);

taskRouter.post('/start', startTimeLog);
taskRouter.post('/stop', stopTimeLog);
taskRouter.post('/manual', logTimeManually);
taskRouter.get('/', getTaskTimeLogs);

// 2. Workspace-Level Router (requires workspace membership checks)
const workspaceRouter = Router({ mergeParams: true });
workspaceRouter.use(requireAuth);
workspaceRouter.use(requireWorkspaceMember);

workspaceRouter.get('/report', getTimeLogReport);

export { taskRouter as taskTimeLogRouter, workspaceRouter as workspaceTimeLogRouter };
