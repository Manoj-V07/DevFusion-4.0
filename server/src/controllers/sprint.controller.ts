import { Request, Response, NextFunction } from 'express';
import { Sprint } from '../models/sprint.model';
import { Task } from '../models/task.model';
import { Project } from '../models/project.model';
import { User } from '../models/user.model';
import { AppError } from '../utils/appError';
import { ApiResponse } from '../utils/apiResponse';
import { createActivityLog } from '../services/activity.service';
import { Types } from 'mongoose';

// Helper: Check if user is Workspace Owner or Project Manager
const canManageSprints = (role: string): boolean => {
  return ['workspace_owner', 'project_manager'].includes(role);
};

// Helper: Determine if task status is completed
const isTaskCompleted = (status: string, kanbanColumns: string[]): boolean => {
  const lastColumn = kanbanColumns && kanbanColumns.length > 0 ? kanbanColumns[kanbanColumns.length - 1] : 'Completed';
  return status.toLowerCase() === 'completed' || status.toLowerCase() === lastColumn.toLowerCase();
};

/**
 * Create a Sprint
 */
export const createSprint = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const projectId = req.project!._id;
    const workspaceId = req.workspace!._id;
    const { name, goal, duration, capacity, startDate, endDate } = req.body;

    if (!canManageSprints(req.workspaceMember!.role)) {
      return next(new AppError('Only Workspace Owners and Project Managers can create sprints', 403));
    }

    if (!name) {
      return next(new AppError('Sprint name is required', 400));
    }

    // Default duration to 2 weeks
    const sprintDuration = duration || 2;
    const sDate = startDate ? new Date(startDate) : undefined;
    const eDate = endDate ? new Date(endDate) : (sDate ? new Date(sDate.getTime() + sprintDuration * 7 * 24 * 60 * 60 * 1000) : undefined);

    const sprint = await Sprint.create({
      name,
      goal,
      duration: sprintDuration,
      capacity: capacity || 0,
      startDate: sDate,
      endDate: eDate,
      status: 'planned',
      projectId,
    });

    // Log Activity
    await createActivityLog({
      userId: req.user!._id,
      action: 'sprint_created',
      description: `Created sprint "${name}" in project "${req.project!.name}"`,
      workspaceId,
      projectId,
      entityId: sprint._id,
      entityType: 'Sprint',
    });

    return ApiResponse.success(res, sprint, 'Sprint created successfully', 201);
  } catch (error) {
    next(error);
  }
};

/**
 * Get all Sprints in a project
 */
export const getProjectSprints = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const projectId = req.project!._id;
    const { status } = req.query;

    const filter: any = { projectId };
    if (status) {
      filter.status = status;
    }

    const sprints = await Sprint.find(filter).sort({ createdAt: -1 });
    return ApiResponse.success(res, sprints, 'Sprints retrieved successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Get a single Sprint by ID
 */
export const getSprintById = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const sprint = await Sprint.findById(req.params.id);
    if (!sprint || sprint.projectId.toString() !== req.project!._id.toString()) {
      return next(new AppError('Sprint not found in this project', 404));
    }

    // Fetch tasks in this sprint
    const tasks = await Task.find({ sprintId: sprint._id }).populate('assigneeId', 'name email avatarUrl');

    return ApiResponse.success(res, { ...sprint.toObject(), tasks }, 'Sprint retrieved successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Update a Sprint
 */
export const updateSprint = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { name, goal, duration, capacity, startDate, endDate, status } = req.body;
    const projectId = req.project!._id;

    if (!canManageSprints(req.workspaceMember!.role)) {
      return next(new AppError('Only Workspace Owners and Project Managers can update sprints', 403));
    }

    const sprint = await Sprint.findById(req.params.id);
    if (!sprint || sprint.projectId.toString() !== projectId.toString()) {
      return next(new AppError('Sprint not found in this project', 404));
    }

    if (name !== undefined) sprint.name = name;
    if (goal !== undefined) sprint.goal = goal;
    if (duration !== undefined) sprint.duration = duration;
    if (capacity !== undefined) sprint.capacity = capacity;
    if (startDate !== undefined) sprint.startDate = startDate ? new Date(startDate) : undefined;
    if (endDate !== undefined) sprint.endDate = endDate ? new Date(endDate) : undefined;
    
    if (status !== undefined) {
      if (!['planned', 'active', 'completed'].includes(status)) {
        return next(new AppError('Invalid sprint status', 400));
      }
      sprint.status = status;
    }

    await sprint.save();

    await createActivityLog({
      userId: req.user!._id,
      action: 'sprint_updated',
      description: `Updated details of sprint "${sprint.name}"`,
      workspaceId: req.workspace!._id,
      projectId,
      entityId: sprint._id,
      entityType: 'Sprint',
    });

    return ApiResponse.success(res, sprint, 'Sprint updated successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Delete a Sprint
 */
export const deleteSprint = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const projectId = req.project!._id;

    if (!canManageSprints(req.workspaceMember!.role)) {
      return next(new AppError('Only Workspace Owners and Project Managers can delete sprints', 403));
    }

    const sprint = await Sprint.findById(req.params.id);
    if (!sprint || sprint.projectId.toString() !== projectId.toString()) {
      return next(new AppError('Sprint not found in this project', 404));
    }

    await Sprint.findByIdAndDelete(sprint._id);

    // Transition all tasks of this sprint back to the general backlog
    await Task.updateMany({ sprintId: sprint._id }, { $unset: { sprintId: 1 } });

    await createActivityLog({
      userId: req.user!._id,
      action: 'sprint_deleted',
      description: `Deleted sprint "${sprint.name}"`,
      workspaceId: req.workspace!._id,
      projectId,
      entityId: sprint._id,
      entityType: 'Sprint',
    });

    return ApiResponse.success(res, null, 'Sprint deleted successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Start a Sprint
 */
export const startSprint = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const projectId = req.project!._id;
    const { startDate, endDate } = req.body;

    if (!canManageSprints(req.workspaceMember!.role)) {
      return next(new AppError('Only Workspace Owners and Project Managers can start sprints', 403));
    }

    const sprint = await Sprint.findById(req.params.id);
    if (!sprint || sprint.projectId.toString() !== projectId.toString()) {
      return next(new AppError('Sprint not found in this project', 404));
    }

    if (sprint.status !== 'planned') {
      return next(new AppError(`Cannot start a sprint that is already ${sprint.status}`, 400));
    }

    // Check if there is already an active sprint in this project
    const activeSprint = await Sprint.findOne({ projectId, status: 'active' });
    if (activeSprint) {
      return next(new AppError(`There is already an active sprint: "${activeSprint.name}". Complete it first.`, 400));
    }

    sprint.status = 'active';
    sprint.startDate = startDate ? new Date(startDate) : new Date();
    sprint.endDate = endDate ? new Date(endDate) : new Date(sprint.startDate.getTime() + (sprint.duration || 2) * 7 * 24 * 60 * 60 * 1000);

    await sprint.save();

    await createActivityLog({
      userId: req.user!._id,
      action: 'sprint_started',
      description: `Started sprint "${sprint.name}"`,
      workspaceId: req.workspace!._id,
      projectId,
      entityId: sprint._id,
      entityType: 'Sprint',
    });

    return ApiResponse.success(res, sprint, 'Sprint started successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Complete a Sprint
 */
export const completeSprint = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const projectId = req.project!._id;
    const { incompleteTasksTarget } = req.body; // 'backlog' or custom sprintId

    if (!canManageSprints(req.workspaceMember!.role)) {
      return next(new AppError('Only Workspace Owners and Project Managers can complete sprints', 403));
    }

    const sprint = await Sprint.findById(req.params.id);
    if (!sprint || sprint.projectId.toString() !== projectId.toString()) {
      return next(new AppError('Sprint not found in this project', 404));
    }

    if (sprint.status !== 'active') {
      return next(new AppError(`Sprint is not active (current status: ${sprint.status})`, 400));
    }

    sprint.status = 'completed';
    await sprint.save();

    // Find all tasks in the sprint
    const allTasks = await Task.find({ sprintId: sprint._id });
    const columns = req.project!.kanbanColumns || [];

    const incompleteTasks = allTasks.filter(task => !isTaskCompleted(task.status, columns));
    const incompleteTaskIds = incompleteTasks.map(t => t._id);

    if (incompleteTaskIds.length > 0) {
      if (incompleteTasksTarget && incompleteTasksTarget !== 'backlog') {
        // Validate target sprint
        const targetSprint = await Sprint.findById(incompleteTasksTarget);
        if (!targetSprint || targetSprint.projectId.toString() !== projectId.toString()) {
          return next(new AppError('Invalid target sprint ID for incomplete tasks', 400));
        }
        if (targetSprint.status === 'completed') {
          return next(new AppError('Cannot move incomplete tasks to a completed sprint', 400));
        }

        await Task.updateMany(
          { _id: { $in: incompleteTaskIds } },
          { $set: { sprintId: targetSprint._id } }
        );
      } else {
        // Move to backlog
        await Task.updateMany(
          { _id: { $in: incompleteTaskIds } },
          { $unset: { sprintId: 1 } }
        );
      }
    }

    await createActivityLog({
      userId: req.user!._id,
      action: 'sprint_completed',
      description: `Completed sprint "${sprint.name}". Transitioned ${incompleteTasks.length} incomplete tasks.`,
      workspaceId: req.workspace!._id,
      projectId,
      entityId: sprint._id,
      entityType: 'Sprint',
    });

    return ApiResponse.success(res, sprint, 'Sprint completed successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Transition tasks from backlog to active/planned sprints
 */
export const transitionTasksToSprint = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const projectId = req.project!._id;
    const { taskIds } = req.body;

    if (!taskIds || !Array.isArray(taskIds) || taskIds.length === 0) {
      return next(new AppError('Provide taskIds (array) to transition', 400));
    }

    const sprint = await Sprint.findById(req.params.id);
    if (!sprint || sprint.projectId.toString() !== projectId.toString()) {
      return next(new AppError('Sprint not found in this project', 404));
    }

    // Verify all tasks belong to this project
    const taskCount = await Task.countDocuments({ _id: { $in: taskIds }, projectId });
    if (taskCount !== taskIds.length) {
      return next(new AppError('Some task IDs are invalid or belong to another project', 400));
    }

    await Task.updateMany(
      { _id: { $in: taskIds }, projectId },
      { $set: { sprintId: sprint._id } }
    );

    await createActivityLog({
      userId: req.user!._id,
      action: 'sprint_tasks_added',
      description: `Added ${taskIds.length} tasks to sprint "${sprint.name}"`,
      workspaceId: req.workspace!._id,
      projectId,
      entityId: sprint._id,
      entityType: 'Sprint',
    });

    return ApiResponse.success(res, null, `Successfully transitioned ${taskIds.length} tasks to sprint`);
  } catch (error) {
    next(error);
  }
};

/**
 * Remove tasks from sprint (moves back to backlog)
 */
export const removeTasksFromSprint = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const projectId = req.project!._id;
    const { taskIds } = req.body;

    if (!taskIds || !Array.isArray(taskIds) || taskIds.length === 0) {
      return next(new AppError('Provide taskIds (array) to remove', 400));
    }

    const sprint = await Sprint.findById(req.params.id);
    if (!sprint || sprint.projectId.toString() !== projectId.toString()) {
      return next(new AppError('Sprint not found in this project', 404));
    }

    await Task.updateMany(
      { _id: { $in: taskIds }, projectId, sprintId: sprint._id },
      { $unset: { sprintId: 1 } }
    );

    await createActivityLog({
      userId: req.user!._id,
      action: 'sprint_tasks_removed',
      description: `Removed ${taskIds.length} tasks from sprint "${sprint.name}"`,
      workspaceId: req.workspace!._id,
      projectId,
      entityId: sprint._id,
      entityType: 'Sprint',
    });

    return ApiResponse.success(res, null, `Successfully removed ${taskIds.length} tasks from sprint`);
  } catch (error) {
    next(error);
  }
};

/**
 * Expose sprint velocity, blockers, completion rates, and burndown data
 */
export const getSprintAnalytics = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const projectId = req.project!._id;
    
    const sprint = await Sprint.findById(req.params.id);
    if (!sprint || sprint.projectId.toString() !== projectId.toString()) {
      return next(new AppError('Sprint not found in this project', 404));
    }

    const columns = req.project!.kanbanColumns || [];

    // All tasks in this sprint
    const allTasks = await Task.find({ sprintId: sprint._id });
    const totalTasks = allTasks.length;
    const completedTasks = allTasks.filter(t => isTaskCompleted(t.status, columns));
    const completedTasksCount = completedTasks.length;

    // Story Points
    const totalStoryPoints = allTasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0);
    const completedStoryPoints = completedTasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0);

    // Completion Rates
    const taskCompletionRate = totalTasks > 0 ? (completedTasksCount / totalTasks) * 100 : 0;
    const storyPointsCompletionRate = totalStoryPoints > 0 ? (completedStoryPoints / totalStoryPoints) * 100 : 0;

    // Blockers
    // 1. Tasks of priority 'high' or 'urgent'
    // 2. Tasks with unresolved dependencies
    const blockerTasks = [];
    for (const task of allTasks) {
      if (isTaskCompleted(task.status, columns)) continue;

      const isHighPriority = ['high', 'urgent'].includes(task.priority);
      let hasUnresolvedDependencies = false;

      if (task.dependencies && task.dependencies.length > 0) {
        const depTasks = await Task.find({ _id: { $in: task.dependencies } });
        hasUnresolvedDependencies = depTasks.some(dt => !isTaskCompleted(dt.status, columns));
      }

      if (isHighPriority || hasUnresolvedDependencies) {
        blockerTasks.push({
          _id: task._id,
          title: task.title,
          priority: task.priority,
          status: task.status,
          reason: isHighPriority ? 'High/Urgent priority' : 'Has uncompleted dependencies'
        });
      }
    }

    // Sprint Velocity (calculated across completed sprints in project)
    const completedSprints = await Sprint.find({ projectId, status: 'completed' });
    const historicalVelocity = [];
    let totalCompletedStoryPointsAllSprints = 0;

    for (const cs of completedSprints) {
      const csTasks = await Task.find({ sprintId: cs._id });
      const csCompletedTasks = csTasks.filter(t => isTaskCompleted(t.status, columns));
      const csCompletedStoryPoints = csCompletedTasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0);
      
      totalCompletedStoryPointsAllSprints += csCompletedStoryPoints;
      historicalVelocity.push({
        sprintId: cs._id,
        name: cs.name,
        completedStoryPoints: csCompletedStoryPoints,
        capacity: cs.capacity || 0
      });
    }

    const averageVelocity = completedSprints.length > 0 ? totalCompletedStoryPointsAllSprints / completedSprints.length : 0;

    // Burndown Data
    // Generate daily burndown data points from startDate to endDate
    const burndownData = [];
    const sDate = sprint.startDate ? new Date(sprint.startDate) : new Date(sprint.createdAt);
    const eDate = sprint.endDate ? new Date(sprint.endDate) : new Date(sDate.getTime() + (sprint.duration || 2) * 7 * 24 * 60 * 60 * 1000);

    // Number of days in sprint
    const diffTime = Math.abs(eDate.getTime() - sDate.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) || 1;

    let remainingSP = totalStoryPoints;

    for (let i = 0; i <= diffDays; i++) {
      const currentDay = new Date(sDate.getTime() + i * 24 * 60 * 60 * 1000);
      currentDay.setHours(23, 59, 59, 999);

      // Find story points completed on or before currentDay
      const spCompletedByDay = completedTasks
        .filter(t => t.updatedAt <= currentDay)
        .reduce((sum, t) => sum + (t.storyPoints || 0), 0);

      burndownData.push({
        day: i,
        date: currentDay.toISOString().split('T')[0],
        remainingStoryPoints: Math.max(0, totalStoryPoints - spCompletedByDay),
        idealRemainingStoryPoints: Math.max(0, totalStoryPoints - (totalStoryPoints / diffDays) * i)
      });
    }

    return ApiResponse.success(res, {
      sprint: {
        _id: sprint._id,
        name: sprint.name,
        status: sprint.status,
        capacity: sprint.capacity,
        totalStoryPoints,
        completedStoryPoints
      },
      completionRates: {
        tasks: {
          total: totalTasks,
          completed: completedTasksCount,
          percentage: taskCompletionRate
        },
        storyPoints: {
          total: totalStoryPoints,
          completed: completedStoryPoints,
          percentage: storyPointsCompletionRate
        }
      },
      blockers: {
        count: blockerTasks.length,
        tasks: blockerTasks
      },
      velocity: {
        averageVelocity,
        historicalVelocity
      },
      burndown: burndownData
    }, 'Sprint analytics calculated successfully');
  } catch (error) {
    next(error);
  }
};
