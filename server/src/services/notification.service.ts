import { Notification } from '../models/notification.model';
import { getIoInstance } from '../config/socket';
import { logger } from '../config/logger';

/**
 * Persist and dispatch real-time user notification
 */
export const sendNotification = async (
  recipientId: string,
  senderId: string | null | undefined,
  type:
    | 'task_assigned'
    | 'task_completed'
    | 'deadline_reminder'
    | 'mention'
    | 'comment_added'
    | 'sprint_started'
    | 'sprint_ended'
    | 'workspace_invite',
  title: string,
  message: string,
  entityId?: string,
  entityType?: 'Task' | 'Comment' | 'Sprint' | 'Workspace' | 'Project' | 'WikiPage' | 'Meeting'
) => {
  try {
    const notification = await Notification.create({
      recipientId,
      senderId: senderId || undefined,
      type,
      title,
      message,
      entityId: entityId || undefined,
      entityType: entityType || undefined,
      isRead: false,
    });

    const populatedNotif = await Notification.findById(notification._id)
      .populate('senderId', 'name email avatarUrl');

    if (populatedNotif) {
      const io = getIoInstance();
      if (io) {
        // Emit in real-time to the recipient's personal room
        io.to(`user:${recipientId}`).emit('new_notification', populatedNotif);
        logger.info(`🔔 Real-time notification dispatched to user:${recipientId} (Type: ${type})`);
      } else {
        logger.warn(`🔔 Socket.IO instance not initialized. Saved notification to DB only.`);
      }
    }

    return notification;
  } catch (error: any) {
    logger.error(`Failed to send notification: ${error.message}`);
  }
};
