import { Request, Response, NextFunction } from 'express';
import { Meeting } from '../models/meeting.model';
import { User } from '../models/user.model';
import { AppError } from '../utils/appError';
import { ApiResponse } from '../utils/apiResponse';
import { createActivityLog } from '../services/activity.service';

/**
 * Create a Meeting in Workspace
 */
export const createMeeting = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const workspaceId = req.workspace!._id;
    const { title, agenda, startTime, endTime, participants, notes, actionItems, projectId } = req.body;

    if (!title || !startTime || !endTime) {
      return next(new AppError('Title, startTime, and endTime are required fields', 400));
    }

    const sTime = new Date(startTime);
    const eTime = new Date(endTime);

    if (eTime <= sTime) {
      return next(new AppError('endTime must be after startTime', 400));
    }

    // Verify all participants exist
    if (participants && Array.isArray(participants)) {
      const userCount = await User.countDocuments({ _id: { $in: participants } });
      if (userCount !== participants.length) {
        return next(new AppError('Some participant user IDs do not exist', 400));
      }
    }

    const meeting = await Meeting.create({
      title,
      agenda,
      startTime: sTime,
      endTime: eTime,
      participants: participants || [],
      notes,
      actionItems: actionItems || [],
      workspaceId,
      projectId: projectId || undefined,
    });

    // Log Activity
    await createActivityLog({
      userId: req.user!._id,
      action: 'meeting_created',
      description: `Created meeting: "${title}"`,
      workspaceId,
      projectId: projectId || undefined,
      entityId: meeting._id,
      entityType: 'Meeting',
    });

    return ApiResponse.success(res, meeting, 'Meeting created successfully', 201);
  } catch (error) {
    next(error);
  }
};

/**
 * Get all meetings in the workspace (with filtering)
 */
export const getMeetings = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const workspaceId = req.workspace!._id;
    const { projectId, userId, startDate, endDate } = req.query;

    const filter: any = { workspaceId };

    if (projectId) filter.projectId = projectId;
    if (userId) filter.participants = userId;

    if (startDate || endDate) {
      filter.startTime = {};
      if (startDate) filter.startTime.$gte = new Date(startDate as string);
      if (endDate) filter.startTime.$lte = new Date(endDate as string);
    }

    const meetings = await Meeting.find(filter)
      .populate('participants', 'name email avatarUrl')
      .sort({ startTime: 1 });

    return ApiResponse.success(res, meetings, 'Meetings retrieved successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Get details of a single meeting
 */
export const getMeetingById = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const meeting = await Meeting.findById(req.params.id)
      .populate('participants', 'name email avatarUrl');

    if (!meeting || meeting.workspaceId.toString() !== req.workspace!._id.toString()) {
      return next(new AppError('Meeting not found in this workspace', 404));
    }

    return ApiResponse.success(res, meeting, 'Meeting details retrieved successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Update details of a meeting
 */
export const updateMeeting = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { title, agenda, startTime, endTime, participants, notes, actionItems, projectId } = req.body;
    const workspaceId = req.workspace!._id;

    const meeting = await Meeting.findById(req.params.id);
    if (!meeting || meeting.workspaceId.toString() !== workspaceId.toString()) {
      return next(new AppError('Meeting not found in this workspace', 404));
    }

    if (title !== undefined) meeting.title = title;
    if (agenda !== undefined) meeting.agenda = agenda;
    if (notes !== undefined) meeting.notes = notes;
    if (actionItems !== undefined) meeting.actionItems = actionItems;
    if (projectId !== undefined) meeting.projectId = projectId || undefined;

    if (startTime !== undefined) meeting.startTime = new Date(startTime);
    if (endTime !== undefined) meeting.endTime = new Date(endTime);

    if (meeting.endTime <= meeting.startTime) {
      return next(new AppError('endTime must be after startTime', 400));
    }

    if (participants !== undefined) {
      if (Array.isArray(participants)) {
        const userCount = await User.countDocuments({ _id: { $in: participants } });
        if (userCount !== participants.length) {
          return next(new AppError('Some participant user IDs do not exist', 400));
        }
        meeting.participants = participants;
      } else {
        return next(new AppError('participants must be an array of user IDs', 400));
      }
    }

    await meeting.save();

    await createActivityLog({
      userId: req.user!._id,
      action: 'meeting_updated',
      description: `Updated meeting: "${meeting.title}"`,
      workspaceId,
      projectId: meeting.projectId,
      entityId: meeting._id,
      entityType: 'Meeting',
    });

    return ApiResponse.success(res, meeting, 'Meeting updated successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Delete a meeting
 */
export const deleteMeeting = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const workspaceId = req.workspace!._id;
    const meeting = await Meeting.findById(req.params.id);

    if (!meeting || meeting.workspaceId.toString() !== workspaceId.toString()) {
      return next(new AppError('Meeting not found in this workspace', 404));
    }

    await Meeting.findByIdAndDelete(meeting._id);

    await createActivityLog({
      userId: req.user!._id,
      action: 'meeting_deleted',
      description: `Deleted meeting: "${meeting.title}"`,
      workspaceId,
      projectId: meeting.projectId,
      entityId: meeting._id,
      entityType: 'Meeting',
    });

    return ApiResponse.success(res, null, 'Meeting deleted successfully');
  } catch (error) {
    next(error);
  }
};
