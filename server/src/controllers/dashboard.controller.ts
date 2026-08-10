import { Request, Response, NextFunction } from 'express';
import { Project } from '../models/project.model';
import { Sprint } from '../models/sprint.model';
import { Task } from '../models/task.model';
import { Notification } from '../models/notification.model';
import { User } from '../models/user.model';
import { ApiResponse } from '../utils/apiResponse';

// Helper: Determine if task status is completed
const isTaskCompleted = (status: string, kanbanColumns: string[]): boolean => {
  const lastColumn = kanbanColumns && kanbanColumns.length > 0 ? kanbanColumns[kanbanColumns.length - 1] : 'Completed';
  return status.toLowerCase() === 'completed' || status.toLowerCase() === lastColumn.toLowerCase();
};

/**
 * Workspace Executive Dashboard Summary Cards
 */
export const getDashboardSummary = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const workspaceId = req.workspace!._id;
    const userId = req.user!._id;

    // Get all projects in the workspace
    const projects = await Project.find({ workspaceId });
    const projectIds = projects.map((p) => p._id);

    // 1. Active Projects Count
    const activeProjectsCount = projects.filter((p) => p.status === 'active').length;

    // 2. Unread Notifications Count
    const unreadNotificationsCount = await Notification.countDocuments({
      recipientId: userId,
      isRead: false,
    });

    // 3. Find Tasks in workspace projects
    const allTasks = await Task.find({ projectId: { $in: projectIds } });

    // 4. Pending Tasks Count (not in completed status)
    let pendingTasksCount = 0;
    const now = new Date();
    const upcomingDeadlines = [];

    for (const project of projects) {
      const projTasks = allTasks.filter((t) => t.projectId.toString() === project._id.toString());
      const columns = project.kanbanColumns || [];

      for (const task of projTasks) {
        const completed = isTaskCompleted(task.status, columns);
        if (!completed) {
          pendingTasksCount++;

          // Check if due within next 7 days
          if (task.dueDate) {
            const diffTime = task.dueDate.getTime() - now.getTime();
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
            if (diffDays >= 0 && diffDays <= 7) {
              upcomingDeadlines.push({
                type: 'task',
                id: task._id,
                title: task.title,
                dueDate: task.dueDate,
                projectName: project.name,
              });
            }
          }
        }
      }

      // Check project deadlines in next 7 days
      if (project.deadline) {
        const diffTime = project.deadline.getTime() - now.getTime();
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        if (diffDays >= 0 && diffDays <= 7) {
          upcomingDeadlines.push({
            type: 'project',
            id: project._id,
            title: project.name,
            dueDate: project.deadline,
            projectName: project.name,
          });
        }
      }
    }

    // 5. Active Sprint Progress
    const activeSprints = await Sprint.find({
      projectId: { $in: projectIds },
      status: 'active',
    });

    const sprintsProgress = [];
    for (const sprint of activeSprints) {
      const project = projects.find((p) => p._id.toString() === sprint.projectId.toString());
      const columns = project?.kanbanColumns || [];

      const sprintTasks = allTasks.filter(
        (t) => t.sprintId && t.sprintId.toString() === sprint._id.toString()
      );

      const totalTasks = sprintTasks.length;
      const completedTasksCount = sprintTasks.filter((t) => isTaskCompleted(t.status, columns)).length;

      const totalStoryPoints = sprintTasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0);
      const completedStoryPoints = sprintTasks
        .filter((t) => isTaskCompleted(t.status, columns))
        .reduce((sum, t) => sum + (t.storyPoints || 0), 0);

      const endDate = sprint.endDate || new Date(sprint.createdAt.getTime() + (sprint.duration || 2) * 7 * 24 * 60 * 60 * 1000);
      const remainingTime = endDate.getTime() - now.getTime();
      const remainingDays = Math.max(0, Math.ceil(remainingTime / (1000 * 60 * 60 * 24)));

      sprintsProgress.push({
        sprintId: sprint._id,
        name: sprint.name,
        projectName: project?.name || 'Unknown',
        totalTasks,
        completedTasksCount,
        totalStoryPoints,
        completedStoryPoints,
        remainingDays,
      });
    }

    // 6. Productivity Score (personal task completion ratio)
    const userTasks = allTasks.filter((t) => t.assigneeId && t.assigneeId.toString() === userId.toString());
    const userTotalTasks = userTasks.length;
    let userProductivityScore = 100; // default for clean slate

    if (userTotalTasks > 0) {
      let userCompletedCount = 0;
      userTasks.forEach((task) => {
        const project = projects.find((p) => p._id.toString() === task.projectId.toString());
        const columns = project?.kanbanColumns || [];
        if (isTaskCompleted(task.status, columns)) {
          userCompletedCount++;
        }
      });
      userProductivityScore = Math.round((userCompletedCount / userTotalTasks) * 100);
    }

    return ApiResponse.success(res, {
      activeProjectsCount,
      pendingTasksCount,
      unreadNotificationsCount,
      upcomingDeadlines: upcomingDeadlines.sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime()),
      sprintsProgress,
      productivityScore: userProductivityScore,
    }, 'Dashboard summary retrieved successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Workspace Executive Dashboard Analytics & Charts
 */
export const getDashboardAnalytics = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const workspaceId = req.workspace!._id;

    // Get all projects in the workspace
    const projects = await Project.find({ workspaceId });
    const projectIds = projects.map((p) => p._id);
    const allTasks = await Task.find({ projectId: { $in: projectIds } });

    // 1. Team Velocity (avg completed story points per completed sprint)
    const completedSprints = await Sprint.find({
      projectId: { $in: projectIds },
      status: 'completed',
    });

    let totalCompletedStoryPoints = 0;
    const historicalVelocity = [];

    for (const sprint of completedSprints) {
      const project = projects.find((p) => p._id.toString() === sprint.projectId.toString());
      const columns = project?.kanbanColumns || [];

      const sprintTasks = allTasks.filter(
        (t) => t.sprintId && t.sprintId.toString() === sprint._id.toString()
      );

      const completedStoryPoints = sprintTasks
        .filter((t) => isTaskCompleted(t.status, columns))
        .reduce((sum, t) => sum + (t.storyPoints || 0), 0);

      totalCompletedStoryPoints += completedStoryPoints;
      historicalVelocity.push({
        sprintId: sprint._id,
        name: sprint.name,
        completedStoryPoints,
        capacity: sprint.capacity || 0,
      });
    }

    const averageVelocity = completedSprints.length > 0 ? Math.round(totalCompletedStoryPoints / completedSprints.length) : 0;

    // 2. Task Completion Rate
    const totalWorkspaceTasks = allTasks.length;
    let totalCompletedTasks = 0;

    allTasks.forEach((task) => {
      const project = projects.find((p) => p._id.toString() === task.projectId.toString());
      const columns = project?.kanbanColumns || [];
      if (isTaskCompleted(task.status, columns)) {
        totalCompletedTasks++;
      }
    });

    const taskCompletionRate = totalWorkspaceTasks > 0 ? Number(((totalCompletedTasks / totalWorkspaceTasks) * 100).toFixed(2)) : 0;

    // 3. Workload Distribution
    const workloadMap: Record<string, { userName: string; activeTaskCount: number; totalStoryPoints: number }> = {};
    const memberIds = req.workspace!.members.map((m) => m.userId.toString());

    // Prepopulate map with active workspace members
    for (const memberId of memberIds) {
      const userObj = await User.findById(memberId).select('name');
      if (userObj) {
        workloadMap[memberId] = { userName: userObj.name, activeTaskCount: 0, totalStoryPoints: 0 };
      }
    }

    allTasks.forEach((task) => {
      const project = projects.find((p) => p._id.toString() === task.projectId.toString());
      const columns = project?.kanbanColumns || [];
      const completed = isTaskCompleted(task.status, columns);

      if (task.assigneeId && !completed) {
        const assigneeStr = task.assigneeId.toString();
        if (workloadMap[assigneeStr]) {
          workloadMap[assigneeStr].activeTaskCount++;
          workloadMap[assigneeStr].totalStoryPoints += task.storyPoints || 0;
        }
      }
    });

    const workloadDistribution = Object.keys(workloadMap).map((key) => ({
      userId: key,
      userName: workloadMap[key].userName,
      activeTaskCount: workloadMap[key].activeTaskCount,
      totalStoryPoints: workloadMap[key].totalStoryPoints,
    }));

    // 4. Project Health Scores
    const now = new Date();
    const projectHealthScores = [];

    for (const project of projects) {
      const projTasks = allTasks.filter((t) => t.projectId.toString() === project._id.toString());
      const columns = project.kanbanColumns || [];
      const totalTasks = projTasks.length;

      if (totalTasks === 0) {
        projectHealthScores.push({
          projectId: project._id,
          projectName: project.name,
          healthScore: 100, // clean health if no tasks created yet
          overdueTasksCount: 0,
          blockerTasksCount: 0,
          progressPercentage: 100,
        });
        continue;
      }

      let completedCount = 0;
      let overdueCount = 0;
      let blockerCount = 0;
      let totalStoryPoints = 0;
      let completedStoryPoints = 0;

      projTasks.forEach((task) => {
        const completed = isTaskCompleted(task.status, columns);
        totalStoryPoints += task.storyPoints || 0;

        if (completed) {
          completedCount++;
          completedStoryPoints += task.storyPoints || 0;
        } else {
          // Check if overdue
          if (task.dueDate && task.dueDate < now) {
            overdueCount++;
          }
          // Check if blocker (high/urgent priority)
          if (['high', 'urgent'].includes(task.priority)) {
            blockerCount++;
          }
        }
      });

      // Milestones check
      const totalMilestones = project.milestones?.length || 0;
      let overdueMilestonesCount = 0;
      if (totalMilestones > 0) {
        project.milestones.forEach((m) => {
          if (m.status !== 'completed' && m.dueDate && m.dueDate < now) {
            overdueMilestonesCount++;
          }
        });
      }

      // Ratios
      const overdueTaskRatio = overdueCount / totalTasks;
      const blockerRatio = blockerCount / totalTasks;
      const overdueMilestoneRatio = totalMilestones > 0 ? overdueMilestonesCount / totalMilestones : 0;
      const progressPercentage = totalStoryPoints > 0 ? Math.round((completedStoryPoints / totalStoryPoints) * 100) : Math.round((completedCount / totalTasks) * 100);

      // Score formula out of 100
      let healthScore = 100 - (overdueTaskRatio * 40) - (blockerRatio * 30) - (overdueMilestoneRatio * 30);
      healthScore = Math.max(0, Math.min(100, Math.round(healthScore)));

      projectHealthScores.push({
        projectId: project._id,
        projectName: project.name,
        healthScore,
        overdueTasksCount: overdueCount,
        blockerTasksCount: blockerCount,
        progressPercentage,
      });
    }

    return ApiResponse.success(res, {
      velocity: {
        averageVelocity,
        historicalVelocity,
      },
      taskCompletion: {
        totalTasks: totalWorkspaceTasks,
        completedTasks: totalCompletedTasks,
        completionRate: taskCompletionRate,
      },
      workloadDistribution,
      projectHealthScores,
    }, 'Dashboard analytics charts retrieved successfully');
  } catch (error) {
    next(error);
  }
};
