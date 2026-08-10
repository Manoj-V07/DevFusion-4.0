import { Request, Response, NextFunction } from 'express';
import { Organization } from '../models/organization.model';
import { AppError } from '../utils/appError';
import { ApiResponse } from '../utils/apiResponse';

const generateSlug = (text: string): string => {
  return text
    .toString()
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-') // Replace spaces with -
    .replace(/[^\w\-]+/g, '') // Remove all non-word chars
    .replace(/\-\-+/g, '-'); // Replace multiple - with single -
};

export const createOrg = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { name } = req.body;

    if (!name) {
      return next(new AppError('Organization name is required', 400));
    }

    let slug = generateSlug(name);
    // Ensure unique slug
    const existing = await Organization.findOne({ slug });
    if (existing) {
      slug = `${slug}-${Math.floor(1000 + Math.random() * 9000)}`;
    }

    const org = await Organization.create({
      name,
      slug,
      status: 'trial',
      billingPlan: 'basic',
    });

    return ApiResponse.success(res, org, 'Organization created successfully', 201);
  } catch (error) {
    next(error);
  }
};

export const getOrgBilling = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = req.params.id;
    const org = await Organization.findById(orgId);

    if (!org) {
      return next(new AppError('Organization not found', 404));
    }

    return ApiResponse.success(
      res,
      {
        organizationId: org._id,
        name: org.name,
        billingPlan: org.billingPlan,
        status: org.status,
      },
      'Billing information retrieved successfully'
    );
  } catch (error) {
    next(error);
  }
};

export const updateOrgBilling = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orgId = req.params.id;
    const { billingPlan } = req.body;

    if (!billingPlan || !['basic', 'premium', 'enterprise'].includes(billingPlan)) {
      return next(new AppError('Valid billingPlan is required (basic, premium, enterprise)', 400));
    }

    const org = await Organization.findById(orgId);
    if (!org) {
      return next(new AppError('Organization not found', 404));
    }

    org.billingPlan = billingPlan;
    if (org.status === 'suspended') {
      org.status = 'active'; // reactive if billing plan updated
    }
    await org.save();

    return ApiResponse.success(res, org, 'Organization billing plan updated successfully');
  } catch (error) {
    next(error);
  }
};
