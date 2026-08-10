import { Request, Response, NextFunction } from 'express';
import { User } from '../models/user.model';
import { Organization } from '../models/organization.model';
import { Workspace } from '../models/workspace.model';
import { ActivityLog } from '../models/activityLog.model';
import { ApiResponse } from '../utils/apiResponse';
import { AppError } from '../utils/appError';

// Mock in-memory global feature flags/settings
let globalSystemSettings = {
  maintenanceMode: false,
  maxWorkspacesPerUser: 10,
  maxProjectsPerWorkspace: 25,
  allowNewSignups: true,
  enableAiFeatures: true,
};

/**
 * List all users in the system
 */
export const getUsers = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const limit = parseInt(req.query.limit as string) || 50;
    const skip = parseInt(req.query.skip as string) || 0;

    const users = await User.find()
      .select('-password -sessions')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    const total = await User.countDocuments();

    return ApiResponse.success(res, { users, total }, 'Users retrieved successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Toggle a user account status (active vs suspended)
 */
export const toggleUserStatus = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const { status } = req.body; // 'active' | 'suspended'

    if (!['active', 'suspended'].includes(status)) {
      return next(new AppError('Invalid status value. Must be active or suspended.', 400));
    }

    const user = await User.findById(id);
    if (!user) {
      return next(new AppError('User not found', 404));
    }

    // Prevent suspending oneself
    if (user._id.toString() === req.user!._id.toString()) {
      return next(new AppError('You cannot suspend your own admin account.', 400));
    }

    user.status = status;
    await user.save();

    return ApiResponse.success(res, user, `User account successfully ${status}`);
  } catch (error) {
    next(error);
  }
};

/**
 * List all organizations in the platform
 */
export const getOrganizations = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgs = await Organization.find()
      .populate('ownerId', 'name email')
      .sort({ createdAt: -1 });

    return ApiResponse.success(res, orgs, 'Platform organizations retrieved successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * List all workspaces in the platform
 */
export const getWorkspaces = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const workspaces = await Workspace.find()
      .populate('ownerId', 'name email')
      .populate('organizationId', 'name')
      .sort({ createdAt: -1 });

    return ApiResponse.success(res, workspaces, 'Platform workspaces retrieved successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * List system-wide activity logs
 */
export const getSystemAuditLogs = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const limit = parseInt(req.query.limit as string) || 100;
    const skip = parseInt(req.query.skip as string) || 0;

    const logs = await ActivityLog.find()
      .populate('userId', 'name email')
      .populate('projectId', 'name')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    return ApiResponse.success(res, logs, 'System audit logs retrieved successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Get global feature flags
 */
export const getGlobalSettings = async (req: Request, res: Response, next: NextFunction) => {
  try {
    return ApiResponse.success(res, globalSystemSettings, 'Global system settings retrieved');
  } catch (error) {
    next(error);
  }
};

/**
 * Update global feature flags
 */
export const updateGlobalSettings = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { maintenanceMode, maxWorkspacesPerUser, maxProjectsPerWorkspace, allowNewSignups, enableAiFeatures } = req.body;

    if (maintenanceMode !== undefined) globalSystemSettings.maintenanceMode = maintenanceMode;
    if (maxWorkspacesPerUser !== undefined) globalSystemSettings.maxWorkspacesPerUser = maxWorkspacesPerUser;
    if (maxProjectsPerWorkspace !== undefined) globalSystemSettings.maxProjectsPerWorkspace = maxProjectsPerWorkspace;
    if (allowNewSignups !== undefined) globalSystemSettings.allowNewSignups = allowNewSignups;
    if (enableAiFeatures !== undefined) globalSystemSettings.enableAiFeatures = enableAiFeatures;

    return ApiResponse.success(res, globalSystemSettings, 'Global settings updated successfully');
  } catch (error) {
    next(error);
  }
};
