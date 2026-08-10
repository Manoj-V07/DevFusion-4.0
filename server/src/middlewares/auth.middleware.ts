import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { User, IUser } from '../models/user.model';
import { Workspace, IWorkspace, IWorkspaceMember } from '../models/workspace.model';
import { Project, IProject } from '../models/project.model';
import { AppError } from '../utils/appError';

declare global {
  namespace Express {
    interface Request {
      user?: IUser;
      workspace?: IWorkspace;
      workspaceMember?: IWorkspaceMember;
      project?: IProject;
    }
  }
}

interface DecodedToken {
  id: string;
  role: string;
}

export const requireAuth = async (req: Request, res: Response, next: NextFunction) => {
  try {
    let token = '';

    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      token = req.headers.authorization.split(' ')[1];
    }

    if (!token) {
      return next(new AppError('Authentication required. Please log in.', 401));
    }

    const secret = process.env.JWT_ACCESS_SECRET || 'default_access_secret';
    let decoded: DecodedToken;

    try {
      decoded = jwt.verify(token, secret) as DecodedToken;
    } catch (err: any) {
      if (err.name === 'TokenExpiredError') {
        return next(new AppError('Access token expired. Please refresh your token.', 401));
      }
      return next(new AppError('Invalid authentication token.', 401));
    }

    const user = await User.findById(decoded.id);

    if (!user) {
      return next(new AppError('User belonging to this token no longer exists.', 401));
    }

    if (user.status === 'suspended') {
      return next(new AppError('Your account has been suspended.', 403));
    }

    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
};

export const requireEmailVerified = (req: Request, res: Response, next: NextFunction) => {
  if (!req.user) {
    return next(new AppError('Authentication required.', 401));
  }

  if (!req.user.emailVerified) {
    return next(new AppError('You must verify your email address to access this resource.', 403));
  }

  next();
};

export const requireRoles = (...roles: string[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401));
    }

    if (!roles.includes(req.user.role)) {
      return next(new AppError('You do not have permission to perform this action.', 403));
    }

    next();
  };
};

// Workspace Scoped Middlewares
export const requireWorkspaceMember = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const workspaceId = req.params.workspaceId || req.params.id || req.body.workspaceId || req.query.workspaceId;

    if (!workspaceId) {
      return next(new AppError('Workspace ID is missing from request parameters, body or query', 400));
    }

    if (!mongooseIsValidObjectId(workspaceId)) {
      return next(new AppError('Invalid Workspace ID format', 400));
    }

    const workspace = await Workspace.findById(workspaceId);
    if (!workspace) {
      return next(new AppError('Workspace not found', 404));
    }

    if (!req.user) {
      return next(new AppError('Authentication required.', 401));
    }

    const member = workspace.members.find(
      (m) => m.userId.toString() === req.user!._id.toString()
    );

    if (!member) {
      return next(new AppError('You are not a member of this workspace', 403));
    }

    req.workspace = workspace;
    req.workspaceMember = member;
    next();
  } catch (error) {
    next(error);
  }
};

export const requireWorkspaceRole = (...roles: ('workspace_owner' | 'project_manager' | 'team_member' | 'client')[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.workspaceMember) {
      return next(new AppError('Workspace membership context is missing. Run requireWorkspaceMember middleware first.', 500));
    }

    if (!roles.includes(req.workspaceMember.role)) {
      return next(new AppError('You do not have the required workspace role to perform this action.', 403));
    }

    next();
  };
};

// Project Scoped Middleware
export const requireProjectMember = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const projectId = req.params.projectId || req.params.id;

    if (!projectId) {
      return next(new AppError('Project ID is missing from request parameters', 400));
    }

    if (!mongooseIsValidObjectId(projectId)) {
      return next(new AppError('Invalid Project ID format', 400));
    }

    const project = await Project.findById(projectId);
    if (!project) {
      return next(new AppError('Project not found', 404));
    }

    if (!req.user) {
      return next(new AppError('Authentication required.', 401));
    }

    // Workspace owners and project managers automatically have project access in their workspace
    const isWorkspaceAdmin =
      req.workspaceMember &&
      ['workspace_owner', 'project_manager'].includes(req.workspaceMember.role);

    // Otherwise, check if user is the project owner or explicitly in the project's member list
    const isProjectOwner = project.ownerId.toString() === req.user._id.toString();
    const isAssignedMember = project.members.some(
      (mId) => mId.toString() === req.user!._id.toString()
    );

    if (!isWorkspaceAdmin && !isProjectOwner && !isAssignedMember) {
      return next(new AppError('You do not have permission to access this project', 403));
    }

    req.project = project;
    next();
  } catch (error) {
    next(error);
  }
};

// Helper function to check if string is a valid ObjectId without importing mongoose in full
const mongooseIsValidObjectId = (id: string): boolean => {
  return /^[0-9a-fA-F]{24}$/.test(id);
};
