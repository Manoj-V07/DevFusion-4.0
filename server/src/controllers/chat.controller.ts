import { Request, Response, NextFunction } from 'express';
import { Message } from '../models/message.model';
import { ApiResponse } from '../utils/apiResponse';

/**
 * Get message history for a channel or DM room
 */
export const getChannelMessages = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const workspaceId = req.workspace!._id;
    const { channelId } = req.params;
    
    // Pagination parameters
    const limit = parseInt(req.query.limit as string) || 50;
    const skip = parseInt(req.query.skip as string) || 0;

    const messages = await Message.find({
      workspaceId,
      channelId,
    })
      .populate('senderId', 'name email avatarUrl')
      .populate('threadedMessages.senderId', 'name email avatarUrl')
      .sort({ createdAt: -1 }) // Sort latest messages first
      .skip(skip)
      .limit(limit);

    // Return in chronological order (oldest first)
    const chronologicalMessages = messages.reverse();

    return ApiResponse.success(res, chronologicalMessages, 'Channel messages retrieved successfully');
  } catch (error) {
    next(error);
  }
};
