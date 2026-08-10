import { Schema, model, Document, Types } from 'mongoose';

export interface IMeeting extends Document {
  title: string;
  agenda?: string;
  startTime: Date;
  endTime: Date;
  participants: Types.ObjectId[];
  notes?: string;
  actionItems: string[];
  workspaceId: Types.ObjectId;
  projectId?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const MeetingSchema = new Schema<IMeeting>(
  {
    title: { type: String, required: true, trim: true },
    agenda: { type: String, trim: true },
    startTime: { type: Date, required: true, index: true },
    endTime: { type: Date, required: true },
    participants: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    notes: { type: String },
    actionItems: { type: [String], default: [] },
    workspaceId: { type: Schema.Types.ObjectId, ref: 'Workspace', required: true, index: true },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', index: true },
  },
  { timestamps: true }
);

export const Meeting = model<IMeeting>('Meeting', MeetingSchema);
