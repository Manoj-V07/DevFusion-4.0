import { Request, Response, NextFunction } from 'express';
import { Project } from '../models/project.model';
import { User } from '../models/user.model';
import { AppError } from '../utils/appError';
import { ApiResponse } from '../utils/apiResponse';
import { createActivityLog } from '../services/activity.service';

export const createProject = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const workspaceId = req.workspace!._id;
    const user = req.user!;
    const { name, description, status, priority, deadline, members, milestones } = req.body;

    if (!name) {
      return next(new AppError('Project name is required', 400));
    }

    // PMs and Owners can create projects
    if (!['workspace_owner', 'project_manager'].includes(req.workspaceMember!.role)) {
      return next(new AppError('Only Workspace Owners and Project Managers can create projects', 403));
    }

    // Parse members and ensure owner is included
    const projectMembers = new Set<string>();
    projectMembers.add(user._id.toString());
    if (members && Array.isArray(members)) {
      members.forEach((mId: string) => projectMembers.add(mId.toString()));
    }

    const project = await Project.create({
      name,
      description,
      workspaceId,
      ownerId: user._id,
      members: Array.from(projectMembers),
      status: status || 'active',
      priority: priority || 'medium',
      deadline,
      milestones: milestones || [],
    });

    // Log Activity
    await createActivityLog({
      userId: user._id,
      action: 'project_created',
      description: `Created project: "${name}"`,
      workspaceId,
      projectId: project._id,
      entityId: project._id,
      entityType: 'Project',
    });

    return ApiResponse.success(res, project, 'Project created successfully', 201);
  } catch (error) {
    next(error);
  }
};

export const getWorkspaceProjects = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const workspaceId = req.workspace!._id;
    const workspaceMember = req.workspaceMember!;
    const userId = req.user!._id;

    const filter: any = { workspaceId };

    // SaaS Role Security: Clients and Team Members receive restricted visibility.
    // Clients and Team Members can only see projects they are members of.
    // Workspace Owners and Project Managers can see all projects in the workspace.
    if (['team_member', 'client'].includes(workspaceMember.role)) {
      filter.members = userId;
    }

    const projects = await Project.find(filter)
      .populate('members', 'name email avatarUrl')
      .populate('ownerId', 'name email avatarUrl');

    return ApiResponse.success(res, projects, 'Projects retrieved successfully');
  } catch (error) {
    next(error);
  }
};

export const getProjectById = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const project = await Project.findById(req.project!._id)
      .populate('members', 'name email avatarUrl')
      .populate('ownerId', 'name email avatarUrl');

    return ApiResponse.success(res, project, 'Project details retrieved successfully');
  } catch (error) {
    next(error);
  }
};

export const updateProject = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const project = req.project!;
    const workspaceMember = req.workspaceMember!;
    const userId = req.user!._id;
    const { name, description, status, priority, deadline } = req.body;

    // Allowed if workspace owner, workspace PM, or project owner/creator
    const isAuthorized =
      ['workspace_owner', 'project_manager'].includes(workspaceMember.role) ||
      project.ownerId.toString() === userId.toString();

    if (!isAuthorized) {
      return next(new AppError('You do not have permission to update this project', 403));
    }

    if (name !== undefined) project.name = name;
    if (description !== undefined) project.description = description;
    if (status !== undefined) project.status = status;
    if (priority !== undefined) project.priority = priority;
    if (deadline !== undefined) project.deadline = deadline;

    await project.save();

    // Log Activity
    await createActivityLog({
      userId: req.user!._id,
      action: 'project_updated',
      description: `Updated project: "${project.name}" details`,
      workspaceId: project.workspaceId,
      projectId: project._id,
      entityId: project._id,
      entityType: 'Project',
    });

    return ApiResponse.success(res, project, 'Project updated successfully');
  } catch (error) {
    next(error);
  }
};

export const deleteProject = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const project = req.project!;
    const workspaceMember = req.workspaceMember!;
    const userId = req.user!._id;

    // Only workspace owners or project owner/creator can delete
    const isAuthorized =
      workspaceMember.role === 'workspace_owner' ||
      project.ownerId.toString() === userId.toString();

    if (!isAuthorized) {
      return next(new AppError('You do not have permission to delete this project', 403));
    }

    await Project.findByIdAndDelete(project._id);

    // Log Activity
    await createActivityLog({
      userId: req.user!._id,
      action: 'project_deleted',
      description: `Deleted project: "${project.name}"`,
      workspaceId: project.workspaceId,
      projectId: project._id,
      entityId: project._id,
      entityType: 'Project',
    });

    return ApiResponse.success(res, null, 'Project deleted successfully');
  } catch (error) {
    next(error);
  }
};

export const addProjectMembers = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const project = req.project!;
    const workspaceMember = req.workspaceMember!;
    const { memberIds } = req.body;

    if (!memberIds || !Array.isArray(memberIds) || memberIds.length === 0) {
      return next(new AppError('Provide memberIds (array) to add members', 400));
    }

    // Restricted to workspace admin roles or project creator
    const isAuthorized =
      ['workspace_owner', 'project_manager'].includes(workspaceMember.role) ||
      project.ownerId.toString() === req.user!._id.toString();

    if (!isAuthorized) {
      return next(new AppError('You do not have permission to manage members of this project', 403));
    }

    // Filter to ensure all input IDs exist in DB
    const validUsers = await User.find({ _id: { $in: memberIds } }, '_id');
    const validIds = validUsers.map((u) => u._id.toString());

    const currentMembers = new Set(project.members.map((m) => m.toString()));
    validIds.forEach((id) => currentMembers.add(id));

    project.members = Array.from(currentMembers).map((id) => new Object(id)) as any;
    await project.save();

    // Log Activity
    await createActivityLog({
      userId: req.user!._id,
      action: 'project_members_added',
      description: `Added ${validIds.length} members to project "${project.name}"`,
      workspaceId: project.workspaceId,
      projectId: project._id,
      entityId: project._id,
      entityType: 'Project',
    });

    return ApiResponse.success(res, project, 'Project members added successfully');
  } catch (error) {
    next(error);
  }
};

export const removeProjectMember = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const project = req.project!;
    const workspaceMember = req.workspaceMember!;
    const targetUserId = req.params.userId;

    // Restricted to workspace admin roles or project creator
    const isAuthorized =
      ['workspace_owner', 'project_manager'].includes(workspaceMember.role) ||
      project.ownerId.toString() === req.user!._id.toString();

    if (!isAuthorized) {
      return next(new AppError('You do not have permission to manage members of this project', 403));
    }

    if (targetUserId === project.ownerId.toString()) {
      return next(new AppError('Cannot remove the project owner/creator from the project', 400));
    }

    const hasMember = project.members.some((m) => m.toString() === targetUserId);
    if (!hasMember) {
      return next(new AppError('User is not a member of this project', 404));
    }

    project.members = project.members.filter((m) => m.toString() !== targetUserId);
    await project.save();

    // Log Activity
    await createActivityLog({
      userId: req.user!._id,
      action: 'project_member_removed',
      description: `Removed member ${targetUserId} from project "${project.name}"`,
      workspaceId: project.workspaceId,
      projectId: project._id,
      entityId: project._id,
      entityType: 'Project',
    });

    return ApiResponse.success(res, project, 'Project member removed successfully');
  } catch (error) {
    next(error);
  }
};

// Milestones
export const createMilestone = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const project = req.project!;
    const workspaceMember = req.workspaceMember!;
    const { title, description, dueDate } = req.body;

    if (!title) {
      return next(new AppError('Milestone title is required', 400));
    }

    const isAuthorized =
      ['workspace_owner', 'project_manager'].includes(workspaceMember.role) ||
      project.ownerId.toString() === req.user!._id.toString();

    if (!isAuthorized) {
      return next(new AppError('You do not have permission to create milestones for this project', 403));
    }

    project.milestones.push({
      title,
      description,
      dueDate,
      status: 'planned',
    });

    await project.save();

    // Log Activity
    await createActivityLog({
      userId: req.user!._id,
      action: 'project_milestone_created',
      description: `Created milestone "${title}" in project "${project.name}"`,
      workspaceId: project.workspaceId,
      projectId: project._id,
      entityId: project._id,
      entityType: 'Project',
    });

    return ApiResponse.success(res, project, 'Milestone created successfully');
  } catch (error) {
    next(error);
  }
};

export const updateMilestoneStatus = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const project = req.project!;
    const { status } = req.body;
    const milestoneId = req.params.milestoneId;

    if (!status || !['planned', 'in_progress', 'completed'].includes(status)) {
      return next(new AppError('Valid status is required (planned, in_progress, completed)', 400));
    }

    const milestone = project.milestones.find((m: any) => m._id.toString() === milestoneId);
    if (!milestone) {
      return next(new AppError('Milestone not found', 404));
    }

    const oldStatus = milestone.status;
    milestone.status = status;
    await project.save();

    // Log Activity
    await createActivityLog({
      userId: req.user!._id,
      action: 'project_milestone_updated',
      description: `Updated milestone "${milestone.title}" status from "${oldStatus}" to "${status}" in project "${project.name}"`,
      workspaceId: project.workspaceId,
      projectId: project._id,
      entityId: project._id,
      entityType: 'Project',
    });

    return ApiResponse.success(res, project, 'Milestone status updated successfully');
  } catch (error) {
    next(error);
  }
};
