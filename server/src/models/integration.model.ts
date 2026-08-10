import { Schema, model, Document, Types } from 'mongoose';

export interface IIntegration extends Document {
  name: 'github' | 'google_calendar' | 'google_drive' | 'slack' | 'discord' | 'zoom' | 'teams';
  workspaceId: Types.ObjectId;
  config: Record<string, any>; // Stores credentials and configuration (access token, webhooks, mapping, etc.)
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const IntegrationSchema = new Schema<IIntegration>(
  {
    name: {
      type: String,
      enum: ['github', 'google_calendar', 'google_drive', 'slack', 'discord', 'zoom', 'teams'],
      required: true,
    },
    workspaceId: { type: Schema.Types.ObjectId, ref: 'Workspace', required: true, index: true },
    config: { type: Schema.Types.Mixed, default: {} },
    isActive: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// Compounded index: integration type unique per workspace
IntegrationSchema.index({ name: 1, workspaceId: 1 }, { unique: true });

export const Integration = model<IIntegration>('Integration', IntegrationSchema);
