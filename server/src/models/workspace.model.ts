import { Schema, model, Document, Types } from 'mongoose';

export interface IWorkspaceMember {
  userId: Types.ObjectId;
  role: 'workspace_owner' | 'project_manager' | 'team_member' | 'client';
  department?: string;
  joinedAt: Date;
}

export interface IWorkspace extends Document {
  name: string;
  slug: string;
  logoUrl?: string;
  organizationId: Types.ObjectId;
  ownerId: Types.ObjectId;
  members: IWorkspaceMember[];
  departments: string[];
  createdAt: Date;
  updatedAt: Date;
}

const WorkspaceMemberSchema = new Schema<IWorkspaceMember>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  role: {
    type: String,
    enum: ['workspace_owner', 'project_manager', 'team_member', 'client'],
    required: true,
  },
  department: { type: String, trim: true },
  joinedAt: { type: Date, default: Date.now },
});

const WorkspaceSchema = new Schema<IWorkspace>(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    logoUrl: { type: String },
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    members: [WorkspaceMemberSchema],
    departments: { type: [String], default: [] },
  },
  { timestamps: true }
);

export const Workspace = model<IWorkspace>('Workspace', WorkspaceSchema);
