import { Schema, model, Document, Types } from 'mongoose';

export interface IMilestone {
  title: string;
  description?: string;
  dueDate?: Date;
  status: 'planned' | 'in_progress' | 'completed';
}

export interface IProject extends Document {
  name: string;
  description?: string;
  workspaceId: Types.ObjectId;
  ownerId: Types.ObjectId;
  members: Types.ObjectId[];
  status: 'active' | 'archived' | 'completed';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  deadline?: Date;
  milestones: IMilestone[];
  kanbanColumns: string[];
  createdAt: Date;
  updatedAt: Date;
}

const MilestoneSchema = new Schema<IMilestone>({
  title: { type: String, required: true, trim: true },
  description: { type: String, trim: true },
  dueDate: { type: Date },
  status: {
    type: String,
    enum: ['planned', 'in_progress', 'completed'],
    default: 'planned',
  },
});

const ProjectSchema = new Schema<IProject>(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    workspaceId: { type: Schema.Types.ObjectId, ref: 'Workspace', required: true, index: true },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    members: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    status: {
      type: String,
      enum: ['active', 'archived', 'completed'],
      default: 'active',
      index: true,
    },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'urgent'],
      default: 'medium',
    },
    deadline: { type: Date },
    milestones: { type: [MilestoneSchema], default: [] },
    kanbanColumns: {
      type: [String],
      default: ['backlog', 'todo', 'in_progress', 'code_review', 'testing', 'completed'],
    },
  },
  { timestamps: true }
);

export const Project = model<IProject>('Project', ProjectSchema);
