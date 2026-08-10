import { Request, Response, NextFunction } from 'express';
import { Role } from '../models/role.model';
import { Permission } from '../models/permission.model';
import { ApiResponse } from '../utils/apiResponse';
import { AppError } from '../utils/appError';

// Seeding helpers
const DEFAULT_PERMISSIONS = [
  { resource: 'projects', action: 'create', description: 'Create Projects' },
  { resource: 'projects', action: 'read', description: 'Read Projects' },
  { resource: 'projects', action: 'update', description: 'Update Projects' },
  { resource: 'projects', action: 'delete', description: 'Delete Projects' },
  { resource: 'tasks', action: 'create', description: 'Create Tasks' },
  { resource: 'tasks', action: 'read', description: 'Read Tasks' },
  { resource: 'tasks', action: 'update', description: 'Update Tasks' },
  { resource: 'tasks', action: 'delete', description: 'Delete Tasks' },
  { resource: 'wiki', action: 'all', description: 'Manage Project Wiki Documents' },
  { resource: 'billing', action: 'all', description: 'Manage Subscription Billing' },
];

const seedDefaultPermissions = async () => {
  const count = await Permission.countDocuments();
  if (count === 0) {
    await Permission.insertMany(DEFAULT_PERMISSIONS);
  }
};

export const getPermissions = async (req: Request, res: Response, next: NextFunction) => {
  try {
    await seedDefaultPermissions();
    const permissions = await Permission.find();
    return ApiResponse.success(res, permissions, 'Permissions retrieved successfully');
  } catch (error) {
    next(error);
  }
};

export const getRoles = async (req: Request, res: Response, next: NextFunction) => {
  try {
    await seedDefaultPermissions();
    const workspaceId = req.query.workspaceId;

    const filter: any = {
      $or: [{ workspaceId: { $exists: false } }, { workspaceId: null }],
    };

    if (workspaceId) {
      filter.$or.push({ workspaceId });
    }

    const roles = await Role.find(filter).populate('permissions');
    return ApiResponse.success(res, roles, 'Roles retrieved successfully');
  } catch (error) {
    next(error);
  }
};

export const createCustomRole = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { name, description, workspaceId, permissions } = req.body;

    if (!name || !workspaceId || !permissions || !Array.isArray(permissions)) {
      return next(new AppError('Role name, workspaceId and permissions (array) are required', 400));
    }

    // Verify all permission IDs exist
    const validCount = await Permission.countDocuments({ _id: { $in: permissions } });
    if (validCount !== permissions.length) {
      return next(new AppError('One or more permission IDs are invalid', 400));
    }

    const existing = await Role.findOne({ name, workspaceId });
    if (existing) {
      return next(new AppError('A role with this name already exists in the workspace', 400));
    }

    const customRole = await Role.create({
      name,
      description,
      workspaceId,
      permissions,
    });

    const populated = await Role.findById(customRole._id).populate('permissions');

    return ApiResponse.success(res, populated, 'Custom role created successfully', 201);
  } catch (error) {
    next(error);
  }
};
