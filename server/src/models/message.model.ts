import { Schema, model, Document, Types } from 'mongoose';

export interface IReaction {
  emoji: string;
  users: Types.ObjectId[];
}

export interface IThreadMessage {
  senderId: Types.ObjectId;
  content: string;
  attachments?: {
    fileName: string;
    fileUrl: string;
    fileType: string;
    fileSize: number;
  }[];
  createdAt: Date;
}

export interface IMessage extends Document {
  senderId: Types.ObjectId;
  channelId: string; // Dynamic identifier (e.g. channel name, roomId, or target userId for DM)
  workspaceId: Types.ObjectId;
  content: string;
  attachments: {
    fileName: string;
    fileUrl: string;
    fileType: string;
    fileSize: number;
  }[];
  threadedMessages: IThreadMessage[];
  reactions: IReaction[];
  createdAt: Date;
  updatedAt: Date;
}

const ReactionSchema = new Schema<IReaction>({
  emoji: { type: String, required: true },
  users: [{ type: Schema.Types.ObjectId, ref: 'User' }],
});

const ThreadMessageSchema = new Schema<IThreadMessage>({
  senderId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  content: { type: String, required: true },
  attachments: [
    {
      fileName: { type: String, required: true },
      fileUrl: { type: String, required: true },
      fileType: { type: String, required: true },
      fileSize: { type: Number, required: true },
    },
  ],
  createdAt: { type: Date, default: Date.now },
});

const MessageSchema = new Schema<IMessage>(
  {
    senderId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    channelId: { type: String, required: true, index: true },
    workspaceId: { type: Schema.Types.ObjectId, ref: 'Workspace', required: true, index: true },
    content: { type: String, required: true, trim: true },
    attachments: [
      {
        fileName: { type: String, required: true },
        fileUrl: { type: String, required: true },
        fileType: { type: String, required: true },
        fileSize: { type: Number, required: true },
      },
    ],
    threadedMessages: { type: [ThreadMessageSchema], default: [] },
    reactions: { type: [ReactionSchema], default: [] },
  },
  { timestamps: true }
);

MessageSchema.index({ workspaceId: 1, channelId: 1, createdAt: -1 });

export const Message = model<IMessage>('Message', MessageSchema);
