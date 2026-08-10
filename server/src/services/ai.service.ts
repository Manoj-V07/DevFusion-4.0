import { Project } from '../models/project.model';
import { Task } from '../models/task.model';
import { WikiPage } from '../models/wikiPage.model';
import { User } from '../models/user.model';
import { AppError } from '../utils/appError';

// Helper: Determine if task status is completed
const isTaskCompleted = (status: string, kanbanColumns: string[]): boolean => {
  const lastColumn = kanbanColumns && kanbanColumns.length > 0 ? kanbanColumns[kanbanColumns.length - 1] : 'Completed';
  return status.toLowerCase() === 'completed' || status.toLowerCase() === lastColumn.toLowerCase();
};

/**
 * Predict project completion risks using task overdue metrics and workload blockers
 */
export const predictProjectRisk = async (projectId: string) => {
  const project = await Project.findById(projectId);
  if (!project) {
    throw new AppError('Project not found', 404);
  }

  const tasks = await Task.find({ projectId });
  const totalTasks = tasks.length;
  const now = new Date();

  if (totalTasks === 0) {
    return {
      projectId,
      projectName: project.name,
      riskLevel: 'low',
      riskScore: 0,
      overdueTasksCount: 0,
      blockerTasksCount: 0,
      progressPercentage: 100,
      recommendations: ['No tasks created yet. Project is in planned state.'],
    };
  }

  let completedCount = 0;
  let overdueCount = 0;
  let blockerCount = 0;
  let totalStoryPoints = 0;
  let completedStoryPoints = 0;

  const columns = project.kanbanColumns || [];

  tasks.forEach((t) => {
    const completed = isTaskCompleted(t.status, columns);
    totalStoryPoints += t.storyPoints || 0;

    if (completed) {
      completedCount++;
      completedStoryPoints += t.storyPoints || 0;
    } else {
      if (t.dueDate && t.dueDate < now) overdueCount++;
      if (['high', 'urgent'].includes(t.priority)) blockerCount++;
    }
  });

  const progressPercentage = totalStoryPoints > 0 
    ? Math.round((completedStoryPoints / totalStoryPoints) * 100) 
    : Math.round((completedCount / totalTasks) * 100);

  // Compute Risk Score
  const overdueRatio = overdueCount / totalTasks;
  const blockerRatio = blockerCount / totalTasks;

  // Score out of 100 (overdues are heavily weighted at 60%, blockers at 40%)
  let riskScore = Math.round((overdueRatio * 60) + (blockerRatio * 40));
  riskScore = Math.max(0, Math.min(100, riskScore));

  let riskLevel: 'low' | 'medium' | 'high' = 'low';
  const recommendations = [];

  if (riskScore >= 60) {
    riskLevel = 'high';
    recommendations.push(
      '⚠️ CRITICAL: Significant portion of project tasks are overdue or blocked.',
      'Suggest load-balancing: reallocate urgent tasks from over-utilized members.',
      'Reschedule upcoming milestones or extend project deadlines immediately.',
      'Conduct a team sync to identify blockers causing delayed deliverables.'
    );
  } else if (riskScore >= 25) {
    riskLevel = 'medium';
    recommendations.push(
      '⚠️ WARNING: Moderate project risk detected.',
      'Check overdue task assignees and verify if support/assistance is required.',
      'Monitor blocker task dependencies to prevent sprint planning delays.'
    );
  } else {
    riskLevel = 'low';
    recommendations.push(
      '✅ Project is on track. Task completion rate is optimal.',
      'Maintain current velocity and workload distributions.'
    );
  }

  return {
    projectId,
    projectName: project.name,
    riskLevel,
    riskScore,
    overdueTasksCount: overdueCount,
    blockerTasksCount: blockerCount,
    progressPercentage,
    recommendations,
  };
};

/**
 * simulated LLM chatbot retrieving workspace wiki pages, tasks, and history details
 */
export const queryWorkspaceChatbot = async (workspaceId: string, q: string) => {
  if (!q || q.trim() === '') {
    return {
      answer: 'Please provide a workspace question or query for me to analyze.',
      citations: [],
    };
  }

  const regex = new RegExp(q, 'i');
  const citations: any[] = [];

  // Search Projects
  const projects = await Project.find({ workspaceId }).select('_id name');
  const projectIds = projects.map(p => p._id);

  // Search DB for matched objects to base the LLM completion on
  const matchedWiki = await WikiPage.findOne({ projectId: { $in: projectIds }, $or: [{ title: regex }, { content: regex }] });
  const matchedTask = await Task.findOne({ projectId: { $in: projectIds }, $or: [{ title: regex }, { description: regex }] }).populate('assigneeId', 'name');

  let answer = `Hello! Based on my search of the workspace, here is what I found regarding "${q}":\n\n`;

  if (matchedWiki) {
    answer += `📚 **Wiki Page: "${matchedWiki.title}"**\n`;
    answer += `> "${matchedWiki.content.substring(0, 150)}${matchedWiki.content.length > 150 ? '...' : ''}"\n\n`;
    citations.push({ type: 'WikiPage', id: matchedWiki._id, name: matchedWiki.title });
  }

  if (matchedTask) {
    const assignee = matchedTask.assigneeId ? (matchedTask.assigneeId as any).name : 'Unassigned';
    answer += `📋 **Task: "${matchedTask.title}"**\n`;
    answer += `- Status: **${matchedTask.status}**\n`;
    answer += `- Assignee: **${assignee}**\n`;
    answer += `- Priority: **${matchedTask.priority}**\n\n`;
    citations.push({ type: 'Task', id: matchedTask._id, name: matchedTask.title });
  }

  if (!matchedWiki && !matchedTask) {
    answer += `I couldn't find any specific tasks or wiki pages in the workspace matching "${q}". Could you clarify or query another keyword?`;
  } else {
    answer += `Let me know if you would like me to compile details or perform further actions on these items!`;
  }

  return {
    answer,
    citations,
  };
};
