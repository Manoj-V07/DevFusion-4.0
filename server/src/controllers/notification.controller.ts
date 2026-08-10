import { Request, Response, NextFunction } from 'express';
import { Notification } from '../models/notification.model';
import { AppError } from '../utils/appError';
import { ApiResponse } from '../utils/apiResponse';

/**
 * Get current user's notifications in workspace
 */
export const getUserNotifications = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!._id;
    const { isRead } = req.query;

    const filter: any = { recipientId: userId };
    
    if (isRead !== undefined) {
      filter.isRead = isRead === 'true';
    }

    const notifications = await Notification.find(filter)
      .populate('senderId', 'name email avatarUrl')
      .sort({ createdAt: -1 });

    return ApiResponse.success(res, notifications, 'Notifications retrieved successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Mark a single notification as read
 */
export const markAsRead = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!._id;
    const notificationId = req.params.id;

    const notification = await Notification.findById(notificationId);
    if (!notification || notification.recipientId.toString() !== userId.toString()) {
      return next(new AppError('Notification not found', 404));
    }

    notification.isRead = true;
    await notification.save();

    return ApiResponse.success(res, notification, 'Notification marked as read');
  } catch (error) {
    next(error);
  }
};

/**
 * Mark all user's notifications as read
 */
export const markAllAsRead = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!._id;

    await Notification.updateMany(
      { recipientId: userId, isRead: false },
      { $set: { isRead: true } }
    );

    return ApiResponse.success(res, null, 'All notifications marked as read');
  } catch (error) {
    next(error);
  }
};
