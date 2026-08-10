import { Request, Response, NextFunction } from 'express';
import { Integration } from '../models/integration.model';
import { Task } from '../models/task.model';
import { Project } from '../models/project.model';
import { User } from '../models/user.model';
import { ApiResponse } from '../utils/apiResponse';
import { AppError } from '../utils/appError';
import { createActivityLog } from '../services/activity.service';

/**
 * Handle Github Webhooks (commit resolutions and issue creation)
 */
export const handleGithubWebhook = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const event = req.headers['x-github-event'];
    const payload = req.body;

    logger_info(`GitHub webhook received event: ${event}`);

    // 1. Handle commit push events
    if (event === 'push' && payload.commits && Array.isArray(payload.commits)) {
      for (const commit of payload.commits) {
        const message = commit.message || '';
        // Look for resolve #taskId or closes #taskId pattern (matching 24-char hex ObjectID)
        const resolveRegex = /(?:resolve|closes)\s+#([0-9a-fA-F]{24})/i;
        const match = message.match(resolveRegex);

        if (match && match[1]) {
          const taskId = match[1];
          const task = await Task.findById(taskId);

          if (task) {
            const project = await Project.findById(task.projectId);
            const columns = project?.kanbanColumns || ['backlog', 'todo', 'in_progress', 'code_review', 'testing', 'completed'];
            const lastColumn = columns[columns.length - 1];

            const oldStatus = task.status;
            task.status = lastColumn;
            await task.save();

            // Log activity log
            await createActivityLog({
              userId: task.reporterId, // fallback to task reporter as agent uploader
              action: 'task_status_changed',
              description: `Closed task "${task.title}" via GitHub commit resolved ("${message.trim()}")`,
              workspaceId: project!.workspaceId,
              projectId: project!._id,
              entityId: task._id,
              entityType: 'Task',
            });
          }
        }
      }
    }

    // 2. Handle issue events
    if (event === 'issues' && payload.action === 'opened' && payload.issue) {
      const repositoryName = payload.repository?.full_name;

      // Find GitHub integration configured for this repository
      const integration = await Integration.findOne({
        name: 'github',
        isActive: true,
        'config.repositoryName': repositoryName,
      });

      if (integration) {
        const projectId = integration.config.defaultProjectId;
        const project = await Project.findById(projectId);

        if (project) {
          const columns = project.kanbanColumns || ['backlog', 'todo', 'in_progress', 'completed'];
          
          // Create task linked to the issue
          const task = await Task.create({
            title: `[GitHub Issue] ${payload.issue.title}`,
            description: payload.issue.body || `Imported issue from GitHub: ${payload.issue.html_url}`,
            projectId: project._id,
            reporterId: project.ownerId, // project owner reporter
            status: columns[0] || 'backlog',
            priority: 'medium',
          });

          await createActivityLog({
            userId: project.ownerId,
            action: 'task_created',
            description: `Auto-created task from GitHub issue: "${payload.issue.title}"`,
            workspaceId: project.workspaceId,
            projectId: project._id,
            entityId: task._id,
            entityType: 'Task',
          });
        }
      }
    }

    return ApiResponse.success(res, { processed: true }, 'Webhook processed successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * List active integrations in a workspace
 */
export const getWorkspaceIntegrations = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const workspaceId = req.workspace!._id;

    // Retrieve or seed core integrations configs
    const integrationNames = ['github', 'google_calendar', 'google_drive', 'slack', 'discord', 'zoom', 'teams'];
    const integrations = [];

    for (const name of integrationNames) {
      let record = await Integration.findOne({ workspaceId, name });
      if (!record) {
        record = await Integration.create({
          name: name as any,
          workspaceId,
          isActive: false,
          config: {},
        });
      }
      integrations.push(record);
    }

    return ApiResponse.success(res, integrations, 'Workspace integrations retrieved successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Toggle integration status
 */
export const toggleIntegration = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const workspaceId = req.workspace!._id;
    const { id } = req.params;
    const { isActive, config } = req.body;

    // PMs and Workspace Owners can toggle integrations
    if (!['workspace_owner', 'project_manager'].includes(req.workspaceMember!.role)) {
      return next(new AppError('Only Workspace Owners and Project Managers can manage integrations', 403));
    }

    const integration = await Integration.findOne({ _id: id, workspaceId });
    if (!integration) {
      return next(new AppError('Integration not found in this workspace', 404));
    }

    if (isActive !== undefined) integration.isActive = isActive;
    if (config !== undefined) integration.config = config;

    await integration.save();

    await createActivityLog({
      userId: req.user!._id,
      action: 'integration_updated',
      description: `${isActive ? 'Enabled' : 'Disabled'} integration "${integration.name}"`,
      workspaceId,
    });

    return ApiResponse.success(res, integration, 'Integration config updated successfully');
  } catch (error) {
    next(error);
  }
};

// Helper: Logging warning/info inside integration processor
const logger_info = (msg: string) => {
  console.log(`[Integration Service] ${msg}`);
};
