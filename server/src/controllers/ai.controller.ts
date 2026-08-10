import { Request, Response, NextFunction } from 'express';
import { predictProjectRisk, queryWorkspaceChatbot } from '../services/ai.service';
import { ApiResponse } from '../utils/apiResponse';
import { AppError } from '../utils/appError';

/**
 * Expose project risk predictions
 */
export const getProjectRiskPrediction = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const projectId = req.params.projectId || req.params.id;
    if (!projectId) {
      return next(new AppError('Project ID is required', 400));
    }

    const prediction = await predictProjectRisk(projectId);
    return ApiResponse.success(res, prediction, 'AI Project risk predictions calculated successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Ask chatbot a question about workspace
 */
export const askWorkspaceChatbot = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const workspaceId = req.workspace!._id;
    const { query } = req.body;

    if (!query) {
      return next(new AppError('query string is required in request body', 400));
    }

    const chatbotResult = await queryWorkspaceChatbot(workspaceId.toString(), query);
    return ApiResponse.success(res, chatbotResult, 'Chatbot query resolved successfully');
  } catch (error) {
    next(error);
  }
};
