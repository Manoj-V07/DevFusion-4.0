import { Request, Response, NextFunction } from 'express';
import { TimeLog } from '../models/timeLog.model';
import { Task } from '../models/task.model';
import { Project } from '../models/project.model';
import { User } from '../models/user.model';
import { AppError } from '../utils/appError';
import { ApiResponse } from '../utils/apiResponse';
import { createActivityLog } from '../services/activity.service';

/**
 * Start active timer for a task
 */
export const startTimeLog = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { taskId } = req.params;
    const userId = req.user!._id;

    // Check task exists
    const task = await Task.findById(taskId);
    if (!task) {
      return next(new AppError('Task not found', 404));
    }

    // Check if user already has an active timer running
    const activeLog = await TimeLog.findOne({ userId, endTime: { $exists: false } });
    if (activeLog) {
      return next(new AppError('You already have an active timer running. Stop it first.', 400));
    }

    const timeLog = await TimeLog.create({
      taskId,
      userId,
      startTime: new Date(),
      isManual: false,
    });

    return ApiResponse.success(res, timeLog, 'Timer started successfully', 201);
  } catch (error) {
    next(error);
  }
};

/**
 * Stop active timer for a task
 */
export const stopTimeLog = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { taskId } = req.params;
    const userId = req.user!._id;

    const activeLog = await TimeLog.findOne({
      taskId,
      userId,
      endTime: { $exists: false },
    });

    if (!activeLog) {
      return next(new AppError('No active timer running for this task and user', 404));
    }

    const endTime = new Date();
    const durationSeconds = Math.round((endTime.getTime() - activeLog.startTime.getTime()) / 1000);

    activeLog.endTime = endTime;
    activeLog.durationSeconds = durationSeconds;
    await activeLog.save();

    // Log Activity
    const task = await Task.findById(taskId);
    await createActivityLog({
      userId,
      action: 'time_logged',
      description: `Logged ${Math.round(durationSeconds / 60)} minutes on task "${task?.title || 'Unknown'}"`,
      workspaceId: req.workspace!._id,
      projectId: task?.projectId,
      entityId: activeLog._id,
      entityType: 'TimeLog',
    });

    return ApiResponse.success(res, activeLog, 'Timer stopped successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Log time manually
 */
export const logTimeManually = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { taskId } = req.params;
    const userId = req.user!._id;
    const { startTime, endTime, durationSeconds, description } = req.body;

    const task = await Task.findById(taskId);
    if (!task) {
      return next(new AppError('Task not found', 404));
    }

    let calculatedDuration = durationSeconds;
    const sTime = startTime ? new Date(startTime) : new Date();
    const eTime = endTime ? new Date(endTime) : undefined;

    if (eTime && !durationSeconds) {
      calculatedDuration = Math.round((eTime.getTime() - sTime.getTime()) / 1000);
    }

    if (!calculatedDuration || calculatedDuration <= 0) {
      return next(new AppError('Invalid duration. Must log at least 1 second.', 400));
    }

    const timeLog = await TimeLog.create({
      taskId,
      userId,
      startTime: sTime,
      endTime: eTime || new Date(sTime.getTime() + calculatedDuration * 1000),
      durationSeconds: calculatedDuration,
      description,
      isManual: true,
    });

    // Log Activity
    await createActivityLog({
      userId,
      action: 'time_logged',
      description: `Manually logged ${Math.round(calculatedDuration / 60)} minutes on task "${task.title}"`,
      workspaceId: req.workspace!._id,
      projectId: task.projectId,
      entityId: timeLog._id,
      entityType: 'TimeLog',
    });

    return ApiResponse.success(res, timeLog, 'Manual time log saved successfully', 201);
  } catch (error) {
    next(error);
  }
};

/**
 * Get all time logs for a task
 */
export const getTaskTimeLogs = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { taskId } = req.params;
    const logs = await TimeLog.find({ taskId })
      .populate('userId', 'name email avatarUrl')
      .sort({ startTime: -1 });

    return ApiResponse.success(res, logs, 'Task time logs retrieved successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Expose workspace-wide timesheet reports
 */
export const getTimeLogReport = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const workspaceId = req.workspace!._id;
    const workspaceMember = req.workspaceMember!;
    const currentUserId = req.user!._id;
    const { projectId, userId, startDate, endDate } = req.query;

    // SaaS Access Check: Team members/clients can only view their own logs
    const isManager = ['workspace_owner', 'project_manager'].includes(workspaceMember.role);
    
    // 1. Get all projects in the workspace
    const projectFilter: any = { workspaceId };
    if (projectId) {
      projectFilter._id = projectId;
    }
    const projects = await Project.find(projectFilter);
    const projectIds = projects.map(p => p._id);

    // 2. Get all tasks in those projects
    const tasks = await Task.find({ projectId: { $in: projectIds } });
    const taskIds = tasks.map(t => t._id);

    // 3. Build log query filters
    const logFilter: any = { taskId: { $in: taskIds } };

    if (!isManager) {
      // Force filter to current user only
      logFilter.userId = currentUserId;
    } else if (userId) {
      logFilter.userId = userId;
    }

    if (startDate || endDate) {
      logFilter.startTime = {};
      if (startDate) logFilter.startTime.$gte = new Date(startDate as string);
      if (endDate) logFilter.startTime.$lte = new Date(endDate as string);
    }

    const logs = await TimeLog.find(logFilter)
      .populate('taskId', 'title projectId')
      .populate('userId', 'name email avatarUrl')
      .sort({ startTime: -1 });

    // 4. Calculate Reporting Summary Stats
    let totalDurationSeconds = 0;
    const projectMap: Record<string, { projectName: string; duration: number }> = {};
    const memberMap: Record<string, { userName: string; duration: number }> = {};

    // Prepopulate project map for grouping
    projects.forEach(p => {
      projectMap[p._id.toString()] = { projectName: p.name, duration: 0 };
    });

    for (const log of logs) {
      const duration = log.durationSeconds || 0;
      totalDurationSeconds += duration;

      // Group by Project
      const taskObj = log.taskId as any;
      if (taskObj && taskObj.projectId) {
        const pIdStr = taskObj.projectId.toString();
        if (projectMap[pIdStr]) {
          projectMap[pIdStr].duration += duration;
        }
      }

      // Group by Member
      const userObj = log.userId as any;
      if (userObj) {
        const uIdStr = userObj._id.toString();
        if (!memberMap[uIdStr]) {
          memberMap[uIdStr] = { userName: userObj.name, duration: 0 };
        }
        memberMap[uIdStr].duration += duration;
      }
    }

    // Convert map groupings to arrays
    const hoursByProject = Object.keys(projectMap).map(key => ({
      projectId: key,
      projectName: projectMap[key].projectName,
      hours: Number((projectMap[key].duration / 3600).toFixed(2)),
    }));

    const hoursByMember = Object.keys(memberMap).map(key => ({
      userId: key,
      userName: memberMap[key].userName,
      hours: Number((memberMap[key].duration / 3600).toFixed(2)),
    }));

    // Calculate Team Utilization (average hours logged per active member)
    const activeMemberCount = Object.keys(memberMap).length || 1;
    const averageHoursPerMember = Number(((totalDurationSeconds / 3600) / activeMemberCount).toFixed(2));

    return ApiResponse.success(res, {
      summary: {
        totalDurationSeconds,
        totalHours: Number((totalDurationSeconds / 3600).toFixed(2)),
        activeMemberCount,
        averageHoursPerMember,
      },
      hoursByProject,
      hoursByMember,
      logs,
    }, 'Timesheet report generated successfully');
  } catch (error) {
    next(error);
  }
};
