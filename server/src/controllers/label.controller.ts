import { Request, Response, NextFunction } from 'express';
import { Label } from '../models/label.model';
import { AppError } from '../utils/appError';
import { ApiResponse } from '../utils/apiResponse';

export const createLabel = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const workspaceId = req.workspace!._id;
    const { name, color } = req.body;

    if (!name || !color) {
      return next(new AppError('Label name and color are required', 400));
    }

    const existing = await Label.findOne({ name, workspaceId });
    if (existing) {
      return next(new AppError('A label with this name already exists in this workspace', 400));
    }

    const label = await Label.create({
      name,
      color,
      workspaceId,
    });

    return ApiResponse.success(res, label, 'Label created successfully', 201);
  } catch (error) {
    next(error);
  }
};

export const getWorkspaceLabels = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const workspaceId = req.workspace!._id;
    const labels = await Label.find({ workspaceId });
    return ApiResponse.success(res, labels, 'Labels retrieved successfully');
  } catch (error) {
    next(error);
  }
};

export const deleteLabel = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const labelId = req.params.id;
    const label = await Label.findById(labelId);

    if (!label) {
      return next(new AppError('Label not found', 404));
    }

    if (label.workspaceId.toString() !== req.workspace!._id.toString()) {
      return next(new AppError('You do not have permission to delete this label', 403));
    }

    await Label.findByIdAndDelete(labelId);
    return ApiResponse.success(res, null, 'Label deleted successfully');
  } catch (error) {
    next(error);
  }
};
