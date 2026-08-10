import { Request, Response, NextFunction } from 'express';
import { ActivityLog } from '../models/activityLog.model';
import { ApiResponse } from '../utils/apiResponse';

export const getWorkspaceActivities = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const workspaceId = req.workspace!._id;

    const activities = await ActivityLog.find({ workspaceId })
      .populate('userId', 'name email avatarUrl')
      .sort({ createdAt: -1 })
      .limit(100);

    return ApiResponse.success(res, activities, 'Workspace activities retrieved successfully');
  } catch (error) {
    next(error);
  }
};

export const getProjectActivities = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const projectId = req.project!._id;

    const activities = await ActivityLog.find({ projectId })
      .populate('userId', 'name email avatarUrl')
      .sort({ createdAt: -1 })
      .limit(100);

    return ApiResponse.success(res, activities, 'Project activities retrieved successfully');
  } catch (error) {
    next(error);
  }
};
