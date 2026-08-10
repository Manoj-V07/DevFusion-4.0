import { Schema, model, Document } from 'mongoose';

export interface IUserSession {
  tokenHash: string;
  device?: string;
  lastUsed: Date;
}

export interface IUser extends Document {
  name: string;
  email: string;
  password?: string;
  googleId?: string;
  emailVerified: boolean;
  role: 'workspace_owner' | 'project_manager' | 'team_member' | 'client' | 'admin';
  status: 'active' | 'inactive' | 'suspended';
  avatarUrl?: string;
  verificationToken?: string;
  verificationTokenExpires?: Date;
  resetPasswordOtp?: string;
  resetPasswordOtpExpires?: Date;
  sessions: IUserSession[];
  twoFactorEnabled: boolean;
  twoFactorSecret?: string;
  twoFactorTempSecret?: string;
  createdAt: Date;
  updatedAt: Date;
}

const UserSessionSchema = new Schema<IUserSession>({
  tokenHash: { type: String, required: true },
  device: { type: String },
  lastUsed: { type: Date, default: Date.now },
});

const UserSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    password: { type: String },
    googleId: { type: String, sparse: true, index: true },
    emailVerified: { type: Boolean, default: false },
    role: {
      type: String,
      enum: ['workspace_owner', 'project_manager', 'team_member', 'client', 'admin'],
      default: 'team_member',
    },
    status: {
      type: String,
      enum: ['active', 'inactive', 'suspended'],
      default: 'active',
    },
    avatarUrl: { type: String },
    verificationToken: { type: String },
    verificationTokenExpires: { type: Date },
    resetPasswordOtp: { type: String },
    resetPasswordOtpExpires: { type: Date },
    sessions: { type: [UserSessionSchema], default: [] },
    twoFactorEnabled: { type: Boolean, default: false },
    twoFactorSecret: { type: String },
    twoFactorTempSecret: { type: String },
  },
  { timestamps: true }
);

export const User = model<IUser>('User', UserSchema);
