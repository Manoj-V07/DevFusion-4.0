import { Router } from 'express';
import { getProjectReport } from '../controllers/report.controller';
import { requireAuth, requireWorkspaceMember, requireProjectMember } from '../middlewares/auth.middleware';

const router = Router({ mergeParams: true });

/**
 * @openapi
 * tags:
 *   name: Reports
 *   description: Exportable project reporting summaries.
 */

router.use(requireAuth);
router.use(requireWorkspaceMember);
router.use(requireProjectMember);

router.get('/summary', getProjectReport);

export default router;
