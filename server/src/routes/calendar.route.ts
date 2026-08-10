import { Router } from 'express';
import { getWorkspaceCalendar, syncGoogleCalendar } from '../controllers/calendar.controller';
import { requireAuth, requireWorkspaceMember } from '../middlewares/auth.middleware';

const router = Router({ mergeParams: true });

/**
 * @openapi
 * tags:
 *   name: Calendar
 *   description: Workspace-wide calendar events consolidation and sync.
 */

router.use(requireAuth);
router.use(requireWorkspaceMember);

router.get('/', getWorkspaceCalendar);
router.post('/sync-google', syncGoogleCalendar);

export default router;
