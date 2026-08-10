import { Schema, model, Document, Types } from 'mongoose';

export interface IAttachmentVersion {
  fileUrl: string;
  fileSize: number;
  uploaderId: Types.ObjectId;
  updatedAt: Date;
}

export interface IAttachment extends Document {
  fileName: string;
  fileUrl: string;
  fileType: string;
  fileSize: number; // in bytes
  taskId?: Types.ObjectId; // Optional task reference
  projectId?: Types.ObjectId; // Optional project reference (required for file drive files)
  uploaderId: Types.ObjectId;
  isFolder: boolean;
  parentFolderId?: Types.ObjectId;
  versionHistory: IAttachmentVersion[];
  createdAt: Date;
  updatedAt: Date;
}

const AttachmentVersionSchema = new Schema<IAttachmentVersion>({
  fileUrl: { type: String, required: true },
  fileSize: { type: Number, required: true },
  uploaderId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  updatedAt: { type: Date, default: Date.now },
});

const AttachmentSchema = new Schema<IAttachment>(
  {
    fileName: { type: String, required: true, trim: true },
    fileUrl: { type: String, required: function(this: any) { return !this.isFolder; }, trim: true }, // Not required for folders
    fileType: { type: String, required: true },
    fileSize: { type: Number, required: true, default: 0 },
    taskId: { type: Schema.Types.ObjectId, ref: 'Task', index: true },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', index: true },
    uploaderId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    isFolder: { type: Boolean, default: false },
    parentFolderId: { type: Schema.Types.ObjectId, ref: 'Attachment', index: true },
    versionHistory: { type: [AttachmentVersionSchema], default: [] },
  },
  { timestamps: true }
);

export const Attachment = model<IAttachment>('Attachment', AttachmentSchema);
