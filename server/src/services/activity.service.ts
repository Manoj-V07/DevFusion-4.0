import { Types } from 'mongoose';
import { ActivityLog } from '../models/activityLog.model';
import { logger } from '../config/logger';

interface ActivityLogParams {
  userId: string | Types.ObjectId;
  action: string;
  description: string;
  workspaceId: string | Types.ObjectId;
  projectId?: string | Types.ObjectId;
  entityId?: string | Types.ObjectId;
  entityType?: string;
}

export const createActivityLog = async (params: ActivityLogParams): Promise<void> => {
  try {
    const activity = await ActivityLog.create({
      userId: new Types.ObjectId(params.userId.toString()),
      action: params.action,
      description: params.description,
      workspaceId: new Types.ObjectId(params.workspaceId.toString()),
      projectId: params.projectId ? new Types.ObjectId(params.projectId.toString()) : undefined,
      entityId: params.entityId ? new Types.ObjectId(params.entityId.toString()) : undefined,
      entityType: params.entityType,
    });

    logger.info(`📝 Activity Logged: [${params.action}] by User ${params.userId} in Workspace ${params.workspaceId}. Description: "${params.description}"`);
  } catch (error: any) {
    logger.error(`❌ Failed to create activity log: ${error.message}`);
  }
};
