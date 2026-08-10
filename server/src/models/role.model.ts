import { Schema, model, Document, Types } from 'mongoose';

export interface IRole extends Document {
  name: string;
  description?: string;
  workspaceId?: Types.ObjectId; // Optional: empty for platform-default roles, set for custom workspace-specific roles
  permissions: Types.ObjectId[]; // References to Permission model
  createdAt: Date;
  updatedAt: Date;
}

const RoleSchema = new Schema<IRole>(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    workspaceId: { type: Schema.Types.ObjectId, ref: 'Workspace', index: true },
    permissions: [{ type: Schema.Types.ObjectId, ref: 'Permission', required: true }],
  },
  { timestamps: true }
);

// Unique index for role names within a workspace (or globally if workspaceId is null)
RoleSchema.index({ name: 1, workspaceId: 1 }, { unique: true });

export const Role = model<IRole>('Role', RoleSchema);
