import { Router } from 'express';
import { getWorkspaceActivities } from '../controllers/activity.controller';
import { requireAuth, requireWorkspaceMember } from '../middlewares/auth.middleware';

const router = Router({ mergeParams: true });

/**
 * @openapi
 * tags:
 *   name: Activities
 *   description: Workspace-wide audit log timeline feeds.
 */

router.get('/', requireAuth, requireWorkspaceMember, getWorkspaceActivities);

export default router;
