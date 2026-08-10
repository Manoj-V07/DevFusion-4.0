import { Router } from 'express';
import {
  createSprint,
  getProjectSprints,
  getSprintById,
  updateSprint,
  deleteSprint,
  startSprint,
  completeSprint,
  transitionTasksToSprint,
  removeTasksFromSprint,
  getSprintAnalytics,
} from '../controllers/sprint.controller';
import { requireAuth, requireWorkspaceMember, requireProjectMember } from '../middlewares/auth.middleware';

const router = Router({ mergeParams: true });

/**
 * @openapi
 * tags:
 *   name: Sprints
 *   description: Sprint planning, tracking, transitions, and analytics.
 */

router.use(requireAuth);
router.use(requireWorkspaceMember);
router.use(requireProjectMember);

// Sprint CRUD operations in project
router.post('/', createSprint);
router.get('/', getProjectSprints);
router.get('/:id', getSprintById);
router.put('/:id', updateSprint);
router.delete('/:id', deleteSprint);

// Sprint lifecycle operations
router.post('/:id/start', startSprint);
router.post('/:id/complete', completeSprint);

// Transitioning tasks to/from sprint
router.post('/:id/tasks', transitionTasksToSprint);
router.post('/:id/remove-tasks', removeTasksFromSprint);

// Sprint analytics
router.get('/:id/analytics', getSprintAnalytics);

export default router;
