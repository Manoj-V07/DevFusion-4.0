import { Schema, model, Document, Types } from 'mongoose';

export interface ISetting extends Document {
  workspaceId: Types.ObjectId;
  generalSettings: {
    allowPublicInvite: boolean;
    allowedEmailDomains: string[];
    timezone: string;
  };
  notificationSettings: {
    emailDigest: boolean;
    taskAssignment: boolean;
    mention: boolean;
    commentAdded: boolean;
  };
  themeSettings: {
    defaultTheme: 'light' | 'dark' | 'system';
    accentColor: string;
  };
  createdAt: Date;
  updatedAt: Date;
}

const SettingSchema = new Schema<ISetting>(
  {
    workspaceId: { type: Schema.Types.ObjectId, ref: 'Workspace', required: true, unique: true, index: true },
    generalSettings: {
      allowPublicInvite: { type: Boolean, default: true },
      allowedEmailDomains: { type: [String], default: [] },
      timezone: { type: String, default: 'UTC' },
    },
    notificationSettings: {
      emailDigest: { type: Boolean, default: true },
      taskAssignment: { type: Boolean, default: true },
      mention: { type: Boolean, default: true },
      commentAdded: { type: Boolean, default: true },
    },
    themeSettings: {
      defaultTheme: { type: String, enum: ['light', 'dark', 'system'], default: 'system' },
      accentColor: { type: String, default: '#3B82F6' }, // blue-500
    },
  },
  { timestamps: true }
);

export const Setting = model<ISetting>('Setting', SettingSchema);
