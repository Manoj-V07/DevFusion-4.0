import { Schema, model, Document, Types } from 'mongoose';

export interface IAttachment extends Document {
  fileName: string;
  fileUrl: string;
  fileType: string;
  fileSize: number; // in bytes
  taskId?: Types.ObjectId; // Optional task reference
  uploaderId: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const AttachmentSchema = new Schema<IAttachment>(
  {
    fileName: { type: String, required: true, trim: true },
    fileUrl: { type: String, required: true, trim: true },
    fileType: { type: String, required: true },
    fileSize: { type: Number, required: true },
    taskId: { type: Schema.Types.ObjectId, ref: 'Task', index: true },
    uploaderId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  },
  { timestamps: true }
);

export const Attachment = model<IAttachment>('Attachment', AttachmentSchema);
