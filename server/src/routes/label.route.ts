import { Router } from 'express';
import { createLabel, getWorkspaceLabels, deleteLabel } from '../controllers/label.controller';
import { requireAuth, requireWorkspaceMember } from '../middlewares/auth.middleware';

const router = Router({ mergeParams: true });

/**
 * @openapi
 * tags:
 *   name: Labels
 *   description: Workspace labels and categories management.
 */

router.use(requireAuth);
router.use(requireWorkspaceMember);

router.post('/', createLabel);
router.get('/', getWorkspaceLabels);
router.delete('/:id', deleteLabel);

export default router;
