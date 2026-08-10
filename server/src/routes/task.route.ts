import { Router } from 'express';
import {
  createTask,
  getProjectTasks,
  getTaskById,
  updateTask,
  deleteTask,
  bulkUpdateTasks,
  createSubtask,
  updateSubtask,
  deleteSubtask,
  addComment,
  getComments,
  deleteComment,
} from '../controllers/task.controller';
import { requireAuth, requireWorkspaceMember, requireProjectMember } from '../middlewares/auth.middleware';

const router = Router({ mergeParams: true });

/**
 * @openapi
 * tags:
 *   name: Tasks
 *   description: Tasks, subtask checklists, and task comments threads.
 */

router.use(requireAuth);
router.use(requireWorkspaceMember);
router.use(requireProjectMember);

// Core Tasks operations in project
router.post('/', createTask);
router.get('/', getProjectTasks);

// Bulk updates (Must be placed before GET /:id)
router.post('/bulk-update', bulkUpdateTasks);

// Single task details
router.get('/:id', getTaskById);
router.put('/:id', updateTask);
router.delete('/:id', deleteTask);

// Subtask checklists operations
router.post('/:taskId/subtasks', createSubtask);
router.put('/:taskId/subtasks/:subtaskId', updateSubtask);
router.delete('/:taskId/subtasks/:subtaskId', deleteSubtask);

// Task comments operations
router.post('/:taskId/comments', addComment);
router.get('/:taskId/comments', getComments);
router.delete('/:taskId/comments/:commentId', deleteComment);

export default router;
