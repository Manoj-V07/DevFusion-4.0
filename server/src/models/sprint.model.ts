import { Schema, model, Document, Types } from 'mongoose';

export interface ISprint extends Document {
  name: string;
  goal?: string;
  startDate?: Date;
  endDate?: Date;
  status: 'planned' | 'active' | 'completed';
  duration?: number; // duration in weeks
  capacity?: number; // capacity in story points
  projectId: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const SprintSchema = new Schema<ISprint>(
  {
    name: { type: String, required: true, trim: true },
    goal: { type: String, trim: true },
    startDate: { type: Date },
    endDate: { type: Date },
    status: {
      type: String,
      enum: ['planned', 'active', 'completed'],
      default: 'planned',
      index: true,
    },
    duration: { type: Number },
    capacity: { type: Number, default: 0 },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
  },
  { timestamps: true }
);

export const Sprint = model<ISprint>('Sprint', SprintSchema);
