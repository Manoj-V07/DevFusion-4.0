import { Router } from 'express';
import {
  createProject,
  getWorkspaceProjects,
  getProjectById,
  updateProject,
  deleteProject,
  addProjectMembers,
  removeProjectMember,
  createMilestone,
  updateMilestoneStatus,
} from '../controllers/project.controller';
import { updateKanbanColumns } from '../controllers/task.controller';
import { getProjectActivities } from '../controllers/activity.controller';
import { requireAuth, requireWorkspaceMember, requireProjectMember } from '../middlewares/auth.middleware';

// mergeParams is required so we can access req.params.workspaceId inside this router!
const router = Router({ mergeParams: true });

/**
 * @openapi
 * tags:
 *   name: Projects
 *   description: Workspace projects, milestone planning, and member assignment.
 */

router.use(requireAuth);
router.use(requireWorkspaceMember);

// Core Project CRUD in workspace
router.post('/', createProject);
router.get('/', getWorkspaceProjects);

// Project specific operations (requires project membership)
router.get('/:id', requireProjectMember, getProjectById);
router.put('/:id', requireProjectMember, updateProject);
router.delete('/:id', requireProjectMember, deleteProject);

// Customizable Kanban columns
router.put('/:id/kanban-columns', requireProjectMember, updateKanbanColumns);

// Project member management
router.post('/:id/members', requireProjectMember, addProjectMembers);
router.delete('/:id/members/:userId', requireProjectMember, removeProjectMember);

// Milestone planning operations
router.post('/:id/milestones', requireProjectMember, createMilestone);
router.put('/:id/milestones/:milestoneId', requireProjectMember, updateMilestoneStatus);

// Project specific activity logs
router.get('/:id/activities', requireProjectMember, getProjectActivities);

export default router;
