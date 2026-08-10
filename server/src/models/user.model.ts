import { Schema, model, Document } from 'mongoose';

export interface IUser extends Document {
  name: string;
  email: string;
  password?: string;
  googleId?: string;
  emailVerified: boolean;
  role: 'workspace_owner' | 'project_manager' | 'team_member' | 'client' | 'admin';
  status: 'active' | 'inactive' | 'suspended';
  avatarUrl?: string;
  createdAt: Date;
  updatedAt: Date;
}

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
  },
  { timestamps: true }
);

export const User = model<IUser>('User', UserSchema);
