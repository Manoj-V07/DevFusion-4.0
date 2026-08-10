import { Schema, model, Document, Types } from 'mongoose';

export interface ITimeLog extends Document {
  taskId: Types.ObjectId;
  userId: Types.ObjectId;
  startTime: Date;
  endTime?: Date;
  durationSeconds?: number;
  description?: string;
  isManual: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const TimeLogSchema = new Schema<ITimeLog>(
  {
    taskId: { type: Schema.Types.ObjectId, ref: 'Task', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    startTime: { type: Date, required: true, index: true },
    endTime: { type: Date },
    durationSeconds: { type: Number, default: 0 },
    description: { type: String, trim: true },
    isManual: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const TimeLog = model<ITimeLog>('TimeLog', TimeLogSchema);
