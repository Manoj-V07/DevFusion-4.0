import { Schema, model, Document, Types } from 'mongoose';

export interface ITask extends Document {
  title: string;
  description?: string;
  assigneeId?: Types.ObjectId;
  reporterId: Types.ObjectId;
  projectId: Types.ObjectId;
  sprintId?: Types.ObjectId;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'backlog' | 'todo' | 'in_progress' | 'code_review' | 'testing' | 'completed';
  dueDate?: Date;
  storyPoints?: number;
  labels: Types.ObjectId[]; // Ref Label
  dependencies: Types.ObjectId[]; // Ref Task
  createdAt: Date;
  updatedAt: Date;
}

const TaskSchema = new Schema<ITask>(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    assigneeId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    reporterId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    sprintId: { type: Schema.Types.ObjectId, ref: 'Sprint', index: true },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'urgent'],
      default: 'medium',
      index: true,
    },
    status: {
      type: String,
      enum: ['backlog', 'todo', 'in_progress', 'code_review', 'testing', 'completed'],
      default: 'backlog',
      index: true,
    },
    dueDate: { type: Date },
    storyPoints: { type: Number, default: 0 },
    labels: [{ type: Schema.Types.ObjectId, ref: 'Label' }],
    dependencies: [{ type: Schema.Types.ObjectId, ref: 'Task' }],
  },
  { timestamps: true }
);

export const Task = model<ITask>('Task', TaskSchema);
