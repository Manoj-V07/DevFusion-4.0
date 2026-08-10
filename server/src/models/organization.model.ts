import { Schema, model, Document } from 'mongoose';

export interface IOrganization extends Document {
  name: string;
  slug: string;
  logoUrl?: string;
  status: 'active' | 'trial' | 'suspended';
  billingPlan: 'basic' | 'premium' | 'enterprise';
  createdAt: Date;
  updatedAt: Date;
}

const OrganizationSchema = new Schema<IOrganization>(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    logoUrl: { type: String },
    status: {
      type: String,
      enum: ['active', 'trial', 'suspended'],
      default: 'trial',
    },
    billingPlan: {
      type: String,
      enum: ['basic', 'premium', 'enterprise'],
      default: 'basic',
    },
  },
  { timestamps: true }
);

export const Organization = model<IOrganization>('Organization', OrganizationSchema);
