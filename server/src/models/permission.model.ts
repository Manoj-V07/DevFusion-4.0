import { Schema, model, Document } from 'mongoose';

export interface IPermission extends Document {
  resource: string;
  action: 'create' | 'read' | 'update' | 'delete' | 'all';
  description?: string;
  createdAt: Date;
  updatedAt: Date;
}

const PermissionSchema = new Schema<IPermission>(
  {
    resource: { type: String, required: true, trim: true },
    action: {
      type: String,
      enum: ['create', 'read', 'update', 'delete', 'all'],
      required: true,
    },
    description: { type: String, trim: true },
  },
  { timestamps: true }
);

// Unique compound index on resource + action
PermissionSchema.index({ resource: 1, action: 1 }, { unique: true });

export const Permission = model<IPermission>('Permission', PermissionSchema);
