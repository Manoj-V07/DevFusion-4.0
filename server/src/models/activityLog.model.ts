import { Schema, model, Document, Types } from 'mongoose';

export interface IActivityLog extends Document {
  userId: Types.ObjectId;
  action: string; // e.g., 'project_created', 'task_status_changed', 'member_added'
  description: string;
  entityId?: Types.ObjectId; // ID of the related object
  entityType?: string; // Type of related object, e.g. 'Project', 'Task', 'Sprint'
  workspaceId: Types.ObjectId;
  projectId?: Types.ObjectId;
  createdAt: Date;
}

const ActivityLogSchema = new Schema<IActivityLog>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    action: { type: String, required: true, index: true },
    description: { type: String, required: true, trim: true },
    entityId: { type: Schema.Types.ObjectId, index: true },
    entityType: { type: String },
    workspaceId: { type: Schema.Types.ObjectId, ref: 'Workspace', required: true, index: true },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', index: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const ActivityLog = model<IActivityLog>('ActivityLog', ActivityLogSchema);
