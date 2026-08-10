import { Request, Response, NextFunction } from 'express';
import { Task } from '../models/task.model';
import { Subtask } from '../models/subtask.model';
import { Comment } from '../models/comment.model';
import { Project } from '../models/project.model';
import { User } from '../models/user.model';
import { AppError } from '../utils/appError';
import { ApiResponse } from '../utils/apiResponse';
import { createActivityLog } from '../services/activity.service';

// Tasks
export const createTask = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const projectId = req.project!._id;
    const workspaceId = req.workspace!._id;
    const user = req.user!;
    const { title, description, assigneeId, priority, status, dueDate, storyPoints, labels, dependencies } = req.body;

    if (!title) {
      return next(new AppError('Task title is required', 400));
    }

    // Validate status is in project columns
    let finalStatus = status;
    const columns = req.project!.kanbanColumns || [];
    if (status && !columns.includes(status)) {
      return next(new AppError(`Invalid status. Must be one of project's Kanban columns: ${columns.join(', ')}`, 400));
    } else if (!status) {
      finalStatus = columns[0] || 'backlog';
    }

    // Verify assignee exists
    if (assigneeId) {
      const assignee = await User.findById(assigneeId);
      if (!assignee) {
        return next(new AppError('Assignee user not found', 404));
      }
    }

    const task = await Task.create({
      title,
      description,
      assigneeId,
      reporterId: user._id,
      projectId,
      priority: priority || 'medium',
      status: finalStatus,
      dueDate,
      storyPoints: storyPoints || 0,
      labels: labels || [],
      dependencies: dependencies || [],
    });

    // Log Activity
    await createActivityLog({
      userId: user._id,
      action: 'task_created',
      description: `Created task: "${title}" in project "${req.project!.name}"`,
      workspaceId,
      projectId,
      entityId: task._id,
      entityType: 'Task',
    });

    return ApiResponse.success(res, task, 'Task created successfully', 201);
  } catch (error) {
    next(error);
  }
};

export const getProjectTasks = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const projectId = req.project!._id;
    const { assigneeId, status, priority } = req.query;

    const filter: any = { projectId };
    if (assigneeId) filter.assigneeId = assigneeId;
    if (status) filter.status = status;
    if (priority) filter.priority = priority;

    const tasks = await Task.find(filter)
      .populate('assigneeId', 'name email avatarUrl')
      .populate('reporterId', 'name email')
      .populate('labels')
      .sort({ createdAt: -1 });

    return ApiResponse.success(res, tasks, 'Tasks retrieved successfully');
  } catch (error) {
    next(error);
  }
};

export const getTaskById = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const taskId = req.params.id;
    const task = await Task.findById(taskId)
      .populate('assigneeId', 'name email avatarUrl')
      .populate('reporterId', 'name email')
      .populate('labels')
      .populate('dependencies', 'title status priority');

    if (!task) {
      return next(new AppError('Task not found', 404));
    }

    // Retrieve subtasks (checklists)
    const subtasks = await Subtask.find({ parentTaskId: taskId });

    // Retrieve comments
    const comments = await Comment.find({ taskId })
      .populate('authorId', 'name email avatarUrl')
      .sort({ createdAt: 1 });

    return ApiResponse.success(
      res,
      { ...task.toObject(), subtasks, comments },
      'Task details retrieved successfully'
    );
  } catch (error) {
    next(error);
  }
};

export const updateTask = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const taskId = req.params.id;
    const { title, description, assigneeId, priority, status, dueDate, storyPoints, labels, dependencies, sprintId } = req.body;
    const project = req.project!;

    const task = await Task.findById(taskId);
    if (!task) {
      return next(new AppError('Task not found', 404));
    }

    const oldStatus = task.status;

    if (title !== undefined) task.title = title;
    if (description !== undefined) task.description = description;
    if (priority !== undefined) task.priority = priority;
    if (dueDate !== undefined) task.dueDate = dueDate;
    if (storyPoints !== undefined) task.storyPoints = storyPoints;
    if (labels !== undefined) task.labels = labels;
    if (dependencies !== undefined) task.dependencies = dependencies;
    if (sprintId !== undefined) task.sprintId = sprintId;

    if (assigneeId !== undefined) {
      if (assigneeId) {
        const assignee = await User.findById(assigneeId);
        if (!assignee) {
          return next(new AppError('Assignee user not found', 404));
        }
        task.assigneeId = assigneeId;
      } else {
        task.assigneeId = undefined; // unassign
      }
    }

    if (status !== undefined) {
      const columns = project.kanbanColumns || [];
      if (!columns.includes(status)) {
        return next(new AppError(`Invalid status. Must be one of project's Kanban columns: ${columns.join(', ')}`, 400));
      }
      task.status = status;
    }

    await task.save();

    // Log Activity
    if (status !== undefined && status !== oldStatus) {
      await createActivityLog({
        userId: req.user!._id,
        action: 'task_status_changed',
        description: `Moved task "${task.title}" status from "${oldStatus}" to "${status}" in project "${project.name}"`,
        workspaceId: project.workspaceId,
        projectId: project._id,
        entityId: task._id,
        entityType: 'Task',
      });
    } else {
      await createActivityLog({
        userId: req.user!._id,
        action: 'task_updated',
        description: `Updated details of task "${task.title}" in project "${project.name}"`,
        workspaceId: project.workspaceId,
        projectId: project._id,
        entityId: task._id,
        entityType: 'Task',
      });
    }

    return ApiResponse.success(res, task, 'Task updated successfully');
  } catch (error) {
    next(error);
  }
};

export const deleteTask = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const taskId = req.params.id;
    const task = await Task.findById(taskId);

    if (!task) {
      return next(new AppError('Task not found', 404));
    }

    await Task.findByIdAndDelete(taskId);
    await Subtask.deleteMany({ parentTaskId: taskId });
    await Comment.deleteMany({ taskId });

    // Log Activity
    await createActivityLog({
      userId: req.user!._id,
      action: 'task_deleted',
      description: `Deleted task "${task.title}" from project "${req.project!.name}"`,
      workspaceId: req.workspace!._id,
      projectId: req.project!._id,
      entityId: task._id,
      entityType: 'Task',
    });

    return ApiResponse.success(res, null, 'Task deleted successfully');
  } catch (error) {
    next(error);
  }
};

export const bulkUpdateTasks = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { taskIds, status, priority, assigneeId, deleteOnly } = req.body;
    const project = req.project!;

    if (!taskIds || !Array.isArray(taskIds) || taskIds.length === 0) {
      return next(new AppError('Provide taskIds (array) for bulk action', 400));
    }

    if (deleteOnly === true) {
      await Task.deleteMany({ _id: { $in: taskIds }, projectId: project._id });
      await Subtask.deleteMany({ parentTaskId: { $in: taskIds } });
      await Comment.deleteMany({ taskId: { $in: taskIds } });

      await createActivityLog({
        userId: req.user!._id,
        action: 'tasks_bulk_deleted',
        description: `Bulk deleted ${taskIds.length} tasks in project "${project.name}"`,
        workspaceId: project.workspaceId,
        projectId: project._id,
      });

      return ApiResponse.success(res, null, 'Tasks bulk deleted successfully');
    }

    // Prepare update parameters
    const updateObj: any = {};
    if (priority !== undefined) updateObj.priority = priority;
    if (assigneeId !== undefined) updateObj.assigneeId = assigneeId || null;

    if (status !== undefined) {
      const columns = project.kanbanColumns || [];
      if (!columns.includes(status)) {
        return next(new AppError(`Invalid status for Kanban workflow: ${columns.join(', ')}`, 400));
      }
      updateObj.status = status;
    }

    if (Object.keys(updateObj).length === 0) {
      return next(new AppError('No update parameters provided (status, priority or assigneeId)', 400));
    }

    await Task.updateMany({ _id: { $in: taskIds }, projectId: project._id }, { $set: updateObj });

    // Log Activity
    await createActivityLog({
      userId: req.user!._id,
      action: 'tasks_bulk_updated',
      description: `Bulk updated parameters for ${taskIds.length} tasks in project "${project.name}"`,
      workspaceId: project.workspaceId,
      projectId: project._id,
    });

    return ApiResponse.success(res, null, 'Tasks bulk updated successfully');
  } catch (error) {
    next(error);
  }
};

// Subtasks (Checklists)
export const createSubtask = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const taskId = req.params.taskId;
    const { title, assigneeId } = req.body;

    if (!title) {
      return next(new AppError('Subtask title is required', 400));
    }

    const task = await Task.findById(taskId);
    if (!task) {
      return next(new AppError('Parent task not found', 404));
    }

    const subtask = await Subtask.create({
      title,
      parentTaskId: taskId,
      assigneeId,
    });

    return ApiResponse.success(res, subtask, 'Subtask checklist item created successfully', 201);
  } catch (error) {
    next(error);
  }
};

export const updateSubtask = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const subtaskId = req.params.subtaskId;
    const { title, isCompleted, assigneeId } = req.body;

    const subtask = await Subtask.findById(subtaskId);
    if (!subtask) {
      return next(new AppError('Subtask not found', 404));
    }

    if (title !== undefined) subtask.title = title;
    if (isCompleted !== undefined) subtask.isCompleted = isCompleted;
    if (assigneeId !== undefined) subtask.assigneeId = assigneeId || undefined;

    await subtask.save();

    return ApiResponse.success(res, subtask, 'Subtask updated successfully');
  } catch (error) {
    next(error);
  }
};

export const deleteSubtask = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const subtaskId = req.params.subtaskId;
    const subtask = await Subtask.findById(subtaskId);

    if (!subtask) {
      return next(new AppError('Subtask not found', 404));
    }

    await Subtask.findByIdAndDelete(subtaskId);

    return ApiResponse.success(res, null, 'Subtask deleted successfully');
  } catch (error) {
    next(error);
  }
};

// Comments
export const addComment = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const taskId = req.params.taskId;
    const { content, mentions } = req.body;
    const user = req.user!;

    if (!content) {
      return next(new AppError('Comment content is required', 400));
    }

    const task = await Task.findById(taskId);
    if (!task) {
      return next(new AppError('Task not found', 404));
    }

    const comment = await Comment.create({
      content,
      taskId,
      authorId: user._id,
      mentions: mentions || [],
    });

    const populated = await Comment.findById(comment._id).populate('authorId', 'name email avatarUrl');

    return ApiResponse.success(res, populated, 'Comment added successfully', 201);
  } catch (error) {
    next(error);
  }
};

export const getComments = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const taskId = req.params.taskId;
    const comments = await Comment.find({ taskId })
      .populate('authorId', 'name email avatarUrl')
      .sort({ createdAt: 1 });

    return ApiResponse.success(res, comments, 'Comments retrieved successfully');
  } catch (error) {
    next(error);
  }
};

export const deleteComment = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const commentId = req.params.commentId;
    const comment = await Comment.findById(commentId);

    if (!comment) {
      return next(new AppError('Comment not found', 404));
    }

    // Only author of comment or workspace owner can delete comment
    const isAuthorized =
      comment.authorId.toString() === req.user!._id.toString() ||
      req.workspaceMember!.role === 'workspace_owner';

    if (!isAuthorized) {
      return next(new AppError('You do not have permission to delete this comment', 403));
    }

    await Comment.findByIdAndDelete(commentId);

    return ApiResponse.success(res, null, 'Comment deleted successfully');
  } catch (error) {
    next(error);
  }
};

// Kanban columns customizations
export const updateKanbanColumns = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const project = req.project!;
    const { columns } = req.body;

    if (!columns || !Array.isArray(columns) || columns.length === 0) {
      return next(new AppError('Provide columns (array of strings) for Kanban board', 400));
    }

    // Verify authorized: workspace owner or project manager
    if (!['workspace_owner', 'project_manager'].includes(req.workspaceMember!.role)) {
      return next(new AppError('Only Workspace Owners and Project Managers can modify Kanban board columns', 403));
    }

    project.kanbanColumns = columns;
    await project.save();

    // Log Activity
    await createActivityLog({
      userId: req.user!._id,
      action: 'project_columns_updated',
      description: `Reconfigured Kanban board columns to: [${columns.join(', ')}] in project "${project.name}"`,
      workspaceId: project.workspaceId,
      projectId: project._id,
      entityId: project._id,
      entityType: 'Project',
    });

    return ApiResponse.success(res, project, 'Kanban columns reconfigured successfully');
  } catch (error) {
    next(error);
  }
};
