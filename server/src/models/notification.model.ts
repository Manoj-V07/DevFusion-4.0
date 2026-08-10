import { Schema, model, Document, Types } from 'mongoose';

export interface INotification extends Document {
  recipientId: Types.ObjectId;
  senderId?: Types.ObjectId;
  type:
    | 'task_assigned'
    | 'task_completed'
    | 'deadline_reminder'
    | 'mention'
    | 'comment_added'
    | 'sprint_started'
    | 'sprint_ended'
    | 'workspace_invite';
  title: string;
  message: string;
  isRead: boolean;
  entityId?: Types.ObjectId; // E.g., taskId, commentId, sprintId
  entityType?: 'Task' | 'Comment' | 'Sprint' | 'Workspace' | 'Project' | 'WikiPage' | 'Meeting';
  createdAt: Date;
  updatedAt: Date;
}

const NotificationSchema = new Schema<INotification>(
  {
    recipientId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    senderId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    type: {
      type: String,
      enum: [
        'task_assigned',
        'task_completed',
        'deadline_reminder',
        'mention',
        'comment_added',
        'sprint_started',
        'sprint_ended',
        'workspace_invite',
      ],
      required: true,
    },
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    isRead: { type: Boolean, default: false, index: true },
    entityId: { type: Schema.Types.ObjectId, index: true },
    entityType: {
      type: String,
      enum: ['Task', 'Comment', 'Sprint', 'Workspace', 'Project', 'WikiPage', 'Meeting'],
    },
  },
  { timestamps: true }
);

export const Notification = model<INotification>('Notification', NotificationSchema);
