import { Schema, model, Document, Types } from 'mongoose';

export interface ILabel extends Document {
  name: string;
  color: string; // e.g. '#FF0000' or 'red'
  workspaceId: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const LabelSchema = new Schema<ILabel>(
  {
    name: { type: String, required: true, trim: true },
    color: { type: String, required: true, default: '#808080' },
    workspaceId: { type: Schema.Types.ObjectId, ref: 'Workspace', required: true, index: true },
  },
  { timestamps: true }
);

// Compounded index: label names must be unique within a workspace
LabelSchema.index({ name: 1, workspaceId: 1 }, { unique: true });

export const Label = model<ILabel>('Label', LabelSchema);
