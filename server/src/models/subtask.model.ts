import { Schema, model, Document, Types } from 'mongoose';

export interface ISubtask extends Document {
  title: string;
  isCompleted: boolean;
  parentTaskId: Types.ObjectId;
  assigneeId?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const SubtaskSchema = new Schema<ISubtask>(
  {
    title: { type: String, required: true, trim: true },
    isCompleted: { type: Boolean, default: false },
    parentTaskId: { type: Schema.Types.ObjectId, ref: 'Task', required: true, index: true },
    assigneeId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
  },
  { timestamps: true }
);

export const Subtask = model<ISubtask>('Subtask', SubtaskSchema);
