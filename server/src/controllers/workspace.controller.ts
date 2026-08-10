import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { Workspace } from '../models/workspace.model';
import { Organization } from '../models/organization.model';
import { User } from '../models/user.model';
import { AppError } from '../utils/appError';
import { ApiResponse } from '../utils/apiResponse';

const generateSlug = (text: string): string => {
  return text
    .toString()
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-') // Replace spaces with -
    .replace(/[^\w\-]+/g, '') // Remove all non-word chars
    .replace(/\-\-+/g, '-'); // Replace multiple - with single -
};

export const createWorkspace = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { name, logoUrl, organizationId, departments } = req.body;
    const user = req.user!;

    if (!name) {
      return next(new AppError('Workspace name is required', 400));
    }

    let finalOrgId = organizationId;

    // Auto-create Organization if not specified
    if (!finalOrgId) {
      const orgName = `${user.name}'s Organization`;
      let orgSlug = generateSlug(orgName);
      const existingOrg = await Organization.findOne({ slug: orgSlug });
      if (existingOrg) {
        orgSlug = `${orgSlug}-${Math.floor(1000 + Math.random() * 9000)}`;
      }

      const newOrg = await Organization.create({
        name: orgName,
        slug: orgSlug,
        billingPlan: 'basic',
        status: 'trial',
      });
      finalOrgId = newOrg._id;
    }

    let workspaceSlug = generateSlug(name);
    const existingWs = await Workspace.findOne({ slug: workspaceSlug });
    if (existingWs) {
      workspaceSlug = `${workspaceSlug}-${Math.floor(1000 + Math.random() * 9000)}`;
    }

    const workspace = await Workspace.create({
      name,
      slug: workspaceSlug,
      logoUrl,
      organizationId: finalOrgId,
      ownerId: user._id,
      members: [
        {
          userId: user._id,
          role: 'workspace_owner',
          joinedAt: new Date(),
        },
      ],
      departments: departments || [],
    });

    return ApiResponse.success(res, workspace, 'Workspace created successfully', 201);
  } catch (error) {
    next(error);
  }
};

export const getMyWorkspaces = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!._id;
    const workspaces = await Workspace.find({ 'members.userId': userId })
      .populate('organizationId', 'name slug billingPlan')
      .populate('ownerId', 'name email avatarUrl');

    return ApiResponse.success(res, workspaces, 'Workspaces retrieved successfully');
  } catch (error) {
    next(error);
  }
};

export const getWorkspaceById = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const workspaceId = req.workspace!._id;

    // Populate user profiles for members
    const workspace = await Workspace.findById(workspaceId)
      .populate('organizationId', 'name slug billingPlan')
      .populate('members.userId', 'name email avatarUrl')
      .populate('ownerId', 'name email avatarUrl');

    return ApiResponse.success(res, workspace, 'Workspace retrieved successfully');
  } catch (error) {
    next(error);
  }
};

export const updateWorkspace = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const workspace = req.workspace!;
    const { name, logoUrl, departments } = req.body;

    if (name) {
      workspace.name = name;
      let workspaceSlug = generateSlug(name);
      const existingWs = await Workspace.findOne({ slug: workspaceSlug, _id: { $ne: workspace._id } });
      if (existingWs) {
        workspaceSlug = `${workspaceSlug}-${Math.floor(1000 + Math.random() * 9000)}`;
      }
      workspace.slug = workspaceSlug;
    }

    if (logoUrl !== undefined) workspace.logoUrl = logoUrl;
    if (departments !== undefined) workspace.departments = departments;

    await workspace.save();

    return ApiResponse.success(res, workspace, 'Workspace updated successfully');
  } catch (error) {
    next(error);
  }
};

export const deleteWorkspace = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const workspaceId = req.workspace!._id;
    await Workspace.findByIdAndDelete(workspaceId);
    return ApiResponse.success(res, null, 'Workspace deleted successfully');
  } catch (error) {
    next(error);
  }
};

export const inviteMember = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const workspace = req.workspace!;
    const { email, role, department } = req.body;

    if (!email || !role) {
      return next(new AppError('Recipient email and member role are required', 400));
    }

    if (!['workspace_owner', 'project_manager', 'team_member', 'client'].includes(role)) {
      return next(new AppError('Invalid role specified', 400));
    }

    // Check if user is already a member
    const user = await User.findOne({ email: email.toLowerCase() });
    if (user) {
      const isMember = workspace.members.some((m) => m.userId.toString() === user._id.toString());
      if (isMember) {
        return next(new AppError('User is already a member of this workspace', 400));
      }
    }

    // Check if invitation already exists and update it, or add new one
    const inviteToken = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

    // Remove any stale invitation for the same email
    workspace.invitations = workspace.invitations.filter((i) => i.email !== email.toLowerCase());

    workspace.invitations.push({
      email: email.toLowerCase(),
      role,
      department,
      token: inviteToken,
      expiresAt,
    });

    await workspace.save();

    const joinLink = `${req.protocol}://${req.get('host')}/api/v1/workspaces/join?token=${inviteToken}`;

    return ApiResponse.success(
      res,
      { email, role, token: inviteToken, inviteLink: joinLink },
      'Member invitation created successfully'
    );
  } catch (error) {
    next(error);
  }
};

export const joinWorkspace = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const token = req.query.token || req.body.token;
    const user = req.user!;

    if (!token) {
      return next(new AppError('Invitation token is required', 400));
    }

    const workspace = await Workspace.findOne({
      'invitations.token': token,
      'invitations.expiresAt': { $gt: new Date() },
    });

    if (!workspace) {
      return next(new AppError('Invitation token is invalid or has expired', 400));
    }

    const invite = workspace.invitations.find((i) => i.token === token)!;

    // Check if user is already a member
    const isMember = workspace.members.some((m) => m.userId.toString() === user._id.toString());
    if (isMember) {
      // Clean up token anyway
      workspace.invitations = workspace.invitations.filter((i) => i.token !== token);
      await workspace.save();
      return next(new AppError('You are already a member of this workspace', 400));
    }

    // Add member
    workspace.members.push({
      userId: user._id,
      role: invite.role,
      department: invite.department,
      joinedAt: new Date(),
    });

    // Remove invitation
    workspace.invitations = workspace.invitations.filter((i) => i.token !== token);
    await workspace.save();

    return ApiResponse.success(
      res,
      { workspaceId: workspace._id, name: workspace.name, role: invite.role },
      'Joined workspace successfully'
    );
  } catch (error) {
    next(error);
  }
};

export const updateMemberRole = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const workspace = req.workspace!;
    const targetUserId = req.params.userId;
    const { role } = req.body;

    if (!role || !['workspace_owner', 'project_manager', 'team_member', 'client'].includes(role)) {
      return next(new AppError('Valid role is required', 400));
    }

    const member = workspace.members.find((m) => m.userId.toString() === targetUserId);
    if (!member) {
      return next(new AppError('User is not a member of this workspace', 404));
    }

    // Cannot demote workspace owner if they are the creator/owner of the workspace, unless they hand it off
    if (targetUserId === workspace.ownerId.toString() && role !== 'workspace_owner') {
      return next(new AppError('Cannot demote the main Workspace Owner. Transfer ownership first.', 400));
    }

    member.role = role;
    await workspace.save();

    return ApiResponse.success(res, workspace, 'Member role updated successfully');
  } catch (error) {
    next(error);
  }
};

export const removeMember = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const workspace = req.workspace!;
    const targetUserId = req.params.userId;

    const memberIndex = workspace.members.findIndex((m) => m.userId.toString() === targetUserId);
    if (memberIndex === -1) {
      return next(new AppError('User is not a member of this workspace', 404));
    }

    // Cannot remove the workspace owner
    if (targetUserId === workspace.ownerId.toString()) {
      return next(new AppError('Cannot remove the primary Workspace Owner from the workspace.', 400));
    }

    workspace.members.splice(memberIndex, 1);
    await workspace.save();

    return ApiResponse.success(res, workspace, 'Member removed from workspace successfully');
  } catch (error) {
    next(error);
  }
};
