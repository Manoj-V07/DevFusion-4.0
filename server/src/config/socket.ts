import jwt from 'jsonwebtoken';
import { Server, Socket } from 'socket.io';
import { Message } from '../models/message.model';
import { User } from '../models/user.model';
import { sendNotification } from '../services/notification.service';
import { logger } from './logger';

let ioInstance: Server;
export const activeSockets = new Map<string, string>(); // userId -> socketId

export const initSocketServer = (io: Server) => {
  ioInstance = io;

  // Socket.IO Authentication Middleware
  io.use((socket: Socket, next) => {
    try {
      const token = (socket.handshake.query.token as string) || (socket.handshake.auth.token as string);

      if (!token) {
        return next(new Error('Authentication error: Token required'));
      }

      const secret = process.env.JWT_ACCESS_SECRET || 'supersecretaccesskey123!';
      const decoded = jwt.verify(token, secret) as { id: string; role: string };

      socket.data.userId = decoded.id;
      next();
    } catch (err: any) {
      logger.error(`Socket auth failed: ${err.message}`);
      return next(new Error('Authentication error: Invalid token'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const userId = socket.data.userId;
    logger.info(`🔌 Client connected: ${socket.id} (User: ${userId})`);

    // Map active connection and join personal room
    activeSockets.set(userId, socket.id);
    socket.join(`user:${userId}`);

    // Join room channel / project
    socket.on('join_channel', (data: { channelId: string }) => {
      const { channelId } = data;
      socket.join(`channel:${channelId}`);
      logger.info(`💬 Socket ${socket.id} joined channel room: channel:${channelId}`);
    });

    // Leave room channel
    socket.on('leave_channel', (data: { channelId: string }) => {
      const { channelId } = data;
      socket.leave(`channel:${channelId}`);
      logger.info(`💬 Socket ${socket.id} left channel room: channel:${channelId}`);
    });

    // Sending a Chat Message
    socket.on('send_message', async (data: { channelId: string; workspaceId: string; content: string; attachments?: any[] }) => {
      try {
        const { channelId, workspaceId, content, attachments } = data;

        if (!content && (!attachments || attachments.length === 0)) {
          return;
        }

        const msg = await Message.create({
          senderId: userId,
          channelId,
          workspaceId,
          content: content || '',
          attachments: attachments || [],
          reactions: [],
          threadedMessages: [],
        });

        const populatedMsg = await Message.findById(msg._id)
          .populate('senderId', 'name email avatarUrl');

        if (populatedMsg) {
          // Broadcast message to channel room
          io.to(`channel:${channelId}`).emit('new_message', populatedMsg);

          // Handle `@mentions` in content
          // Regex looking for username/email formatted mentions like @John (non-whitespace characters)
          const mentionRegex = /@([\w\-]+)/g;
          const matches = content.match(mentionRegex);

          if (matches && matches.length > 0) {
            const senderUser = await User.findById(userId);
            const senderName = senderUser?.name || 'A team member';

            for (const match of matches) {
              const username = match.substring(1); // remove @
              // Find matching user in DB
              const recipient = await User.findOne({
                $or: [
                  { name: { $regex: new RegExp(`^${username}$`, 'i') } },
                  { email: { $regex: new RegExp(`^${username}`, 'i') } },
                ],
              });

              if (recipient && recipient._id.toString() !== userId.toString()) {
                await sendNotification(
                  recipient._id.toString(),
                  userId,
                  'mention',
                  'Mentioned in Chat',
                  `${senderName} mentioned you: "${content.substring(0, 50)}${content.length > 50 ? '...' : ''}"`,
                  msg._id.toString(),
                  'Comment' // E.g., Comment or Message type link
                );
              }
            }
          }
        }
      } catch (err: any) {
        logger.error(`Error sending socket message: ${err.message}`);
      }
    });

    // Adding Emoji Reaction to Message
    socket.on('add_reaction', async (data: { messageId: string; emoji: string }) => {
      try {
        const { messageId, emoji } = data;

        const message = await Message.findById(messageId);
        if (!message) return;

        // Toggle user emoji reaction
        const reactionIndex = message.reactions.findIndex((r) => r.emoji === emoji);

        if (reactionIndex > -1) {
          const userIndex = message.reactions[reactionIndex].users.findIndex(
            (uId) => uId.toString() === userId.toString()
          );

          if (userIndex > -1) {
            // Remove user reaction
            message.reactions[reactionIndex].users.splice(userIndex, 1);
            // If no users left, remove emoji reaction fully
            if (message.reactions[reactionIndex].users.length === 0) {
              message.reactions.splice(reactionIndex, 1);
            }
          } else {
            // Add user to reaction
            message.reactions[reactionIndex].users.push(userId);
          }
        } else {
          // Push new reaction
          message.reactions.push({
            emoji,
            users: [userId],
          });
        }

        await message.save();

        // Broadcast reaction update to room
        io.to(`channel:${message.channelId}`).emit('reaction_updated', {
          messageId,
          reactions: message.reactions,
        });
      } catch (err: any) {
        logger.error(`Error adding reaction: ${err.message}`);
      }
    });

    // Adding Thread reply message
    socket.on('add_thread_message', async (data: { messageId: string; content: string; attachments?: any[] }) => {
      try {
        const { messageId, content, attachments } = data;

        if (!content && (!attachments || attachments.length === 0)) return;

        const message = await Message.findById(messageId);
        if (!message) return;

        message.threadedMessages.push({
          senderId: userId,
          content,
          attachments: attachments || [],
          createdAt: new Date(),
        });

        await message.save();

        const populatedMsg = await Message.findById(messageId)
          .populate('threadedMessages.senderId', 'name email avatarUrl');

        if (populatedMsg) {
          // Broadcast thread updates to channel room
          io.to(`channel:${message.channelId}`).emit('thread_updated', {
            messageId,
            threadedMessages: populatedMsg.threadedMessages,
          });
        }
      } catch (err: any) {
        logger.error(`Error adding thread message: ${err.message}`);
      }
    });

    socket.on('disconnect', () => {
      logger.info(`🔌 Client disconnected: ${socket.id} (User: ${userId})`);
      activeSockets.delete(userId);
    });
  });
};

export const getIoInstance = (): Server | undefined => {
  return ioInstance;
};
