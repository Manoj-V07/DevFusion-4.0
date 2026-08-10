import { Schema, model, Document, Types } from 'mongoose';

export interface IComment extends Document {
  content: string;
  taskId: Types.ObjectId;
  authorId: Types.ObjectId;
  mentions: Types.ObjectId[]; // List of mentioned Users
  createdAt: Date;
  updatedAt: Date;
}

const CommentSchema = new Schema<IComment>(
  {
    content: { type: String, required: true, trim: true },
    taskId: { type: Schema.Types.ObjectId, ref: 'Task', required: true, index: true },
    authorId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    mentions: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  },
  { timestamps: true }
);

export const Comment = model<IComment>('Comment', CommentSchema);
