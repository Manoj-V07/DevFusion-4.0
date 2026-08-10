import { Request, Response, NextFunction } from 'express';
import { Project } from '../models/project.model';
import { Task } from '../models/task.model';
import { TimeLog } from '../models/timeLog.model';
import { User } from '../models/user.model';
import { ActivityLog } from '../models/activityLog.model';
import { AppError } from '../utils/appError';
import { ApiResponse } from '../utils/apiResponse';

// Helper: Determine if task status is completed
const isTaskCompleted = (status: string, kanbanColumns: string[]): boolean => {
  const lastColumn = kanbanColumns && kanbanColumns.length > 0 ? kanbanColumns[kanbanColumns.length - 1] : 'Completed';
  return status.toLowerCase() === 'completed' || status.toLowerCase() === lastColumn.toLowerCase();
};

/**
 * Get and Export Project Summary Report
 */
export const getProjectReport = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const project = req.project!;
    const projectId = project._id;
    const format = req.query.format as string;

    // Fetch related data
    const tasks = await Task.find({ projectId }).populate('assigneeId', 'name email');
    const taskIds = tasks.map(t => t._id);

    const timeLogs = await TimeLog.find({ taskId: { $in: taskIds } }).populate('userId', 'name');
    const activityLogs = await ActivityLog.find({ projectId }).sort({ createdAt: -1 }).limit(15);

    // 1. Task Status Breakdown
    const statusCounts: Record<string, number> = {};
    const columns = project.kanbanColumns || ['backlog', 'todo', 'in_progress', 'code_review', 'testing', 'completed'];
    columns.forEach(col => { statusCounts[col] = 0; });
    
    tasks.forEach(t => {
      const colName = t.status || 'backlog';
      statusCounts[colName] = (statusCounts[colName] || 0) + 1;
    });

    // 2. Member Contributions (tasks completed & hours logged)
    const memberStats: Record<string, { name: string; assigned: number; completed: number; hoursLogged: number }> = {};
    
    // Populate base workspace project members
    for (const mId of project.members) {
      const u = await User.findById(mId).select('name');
      if (u) {
        memberStats[mId.toString()] = { name: u.name, assigned: 0, completed: 0, hoursLogged: 0 };
      }
    }

    // Process tasks per user
    tasks.forEach(t => {
      if (t.assigneeId) {
        const aIdStr = t.assigneeId.toString();
        if (memberStats[aIdStr]) {
          memberStats[aIdStr].assigned++;
          if (isTaskCompleted(t.status, columns)) {
            memberStats[aIdStr].completed++;
          }
        }
      }
    });

    // Process time logs per user
    timeLogs.forEach(log => {
      if (log.userId) {
        const uIdStr = log.userId.toString();
        const taskObj = tasks.find(t => t._id.toString() === log.taskId.toString());
        if (taskObj && memberStats[uIdStr]) {
          memberStats[uIdStr].hoursLogged += (log.durationSeconds || 0) / 3600;
        }
      }
    });

    const memberContributions = Object.keys(memberStats).map(key => ({
      userId: key,
      name: memberStats[key].name,
      tasksAssigned: memberStats[key].assigned,
      tasksCompleted: memberStats[key].completed,
      hoursLogged: Number(memberStats[key].hoursLogged.toFixed(2)),
    }));

    // Calculate Project Health Score (formula similar to dashboard health scores)
    const now = new Date();
    const totalTasks = tasks.length;
    let overdueCount = 0;
    let blockerCount = 0;
    let totalStoryPoints = 0;
    let completedStoryPoints = 0;

    tasks.forEach((t) => {
      const completed = isTaskCompleted(t.status, columns);
      totalStoryPoints += t.storyPoints || 0;
      if (completed) {
        completedStoryPoints += t.storyPoints || 0;
      } else {
        if (t.dueDate && t.dueDate < now) overdueCount++;
        if (['high', 'urgent'].includes(t.priority)) blockerCount++;
      }
    });

    const totalMilestones = project.milestones?.length || 0;
    let overdueMilestonesCount = 0;
    project.milestones.forEach((m) => {
      if (m.status !== 'completed' && m.dueDate && m.dueDate < now) overdueMilestonesCount++;
    });

    const overdueTaskRatio = totalTasks > 0 ? overdueCount / totalTasks : 0;
    const blockerRatio = totalTasks > 0 ? blockerCount / totalTasks : 0;
    const overdueMilestoneRatio = totalMilestones > 0 ? overdueMilestonesCount / totalMilestones : 0;
    
    let healthScore = 100 - (overdueTaskRatio * 40) - (blockerRatio * 30) - (overdueMilestoneRatio * 30);
    healthScore = Math.max(0, Math.min(100, Math.round(healthScore)));
    const progressPercentage = totalStoryPoints > 0 ? Math.round((completedStoryPoints / totalStoryPoints) * 100) : 0;

    // Check Format request
    if (format === 'csv') {
      let csvContent = '';
      
      // Project Header Metadata
      csvContent += `PROJECT SUMMARY REPORT\n`;
      csvContent += `Project Name,${project.name}\n`;
      csvContent += `Description,${project.description || 'N/A'}\n`;
      csvContent += `Status,${project.status}\n`;
      csvContent += `Priority,${project.priority}\n`;
      csvContent += `Deadline,${project.deadline ? project.deadline.toISOString().split('T')[0] : 'N/A'}\n`;
      csvContent += `Project Health Score,${healthScore}%\n`;
      csvContent += `Progress,${progressPercentage}%\n\n`;

      // Task Status Table
      csvContent += `TASK STATUS DISTRIBUTION\n`;
      csvContent += `Status,Tasks Count\n`;
      Object.keys(statusCounts).forEach(col => {
        csvContent += `"${col}",${statusCounts[col]}\n`;
      });
      csvContent += `\n`;

      // Milestones Table
      csvContent += `MILESTONES SUMMARY\n`;
      csvContent += `Title,Status,Due Date\n`;
      if (project.milestones && project.milestones.length > 0) {
        project.milestones.forEach(m => {
          csvContent += `"${m.title}",${m.status},${m.dueDate ? m.dueDate.toISOString().split('T')[0] : 'N/A'}\n`;
        });
      } else {
        csvContent += `No milestones defined\n`;
      }
      csvContent += `\n`;

      // Member Contribution Table
      csvContent += `TEAM MEMBER CONTRIBUTIONS\n`;
      csvContent += `Name,Tasks Assigned,Tasks Completed,Hours Logged\n`;
      memberContributions.forEach(member => {
        csvContent += `"${member.name}",${member.tasksAssigned},${member.tasksCompleted},${member.hoursLogged}\n`;
      });
      csvContent += `\n`;

      // Tasks List Detail Table
      csvContent += `PROJECT DETAILED TASKS\n`;
      csvContent += `Task ID,Title,Status,Priority,Assignee,Story Points,Due Date\n`;
      tasks.forEach(t => {
        const assignee = t.assigneeId ? (t.assigneeId as any).name : 'Unassigned';
        csvContent += `${t._id},"${t.title}",${t.status},${t.priority},"${assignee}",${t.storyPoints || 0},${t.dueDate ? t.dueDate.toISOString().split('T')[0] : 'N/A'}\n`;
      });

      // Write headers and send CSV string
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="project-${projectId}-report.csv"`);
      return res.status(200).send(csvContent);
    }

    // Default: JSON report
    return ApiResponse.success(res, {
      project: {
        _id: project._id,
        name: project.name,
        description: project.description,
        status: project.status,
        priority: project.priority,
        deadline: project.deadline,
        healthScore,
        progressPercentage,
      },
      statusDistribution: statusCounts,
      milestones: project.milestones,
      memberContributions,
      recentActivities: activityLogs.map(log => ({
        action: log.action,
        description: log.description,
        createdAt: log.createdAt,
      })),
    }, 'Project summary report generated successfully');
  } catch (error) {
    next(error);
  }
};
