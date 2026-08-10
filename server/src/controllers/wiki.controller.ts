import { Request, Response, NextFunction } from 'express';
import { WikiPage } from '../models/wikiPage.model';
import { AppError } from '../utils/appError';
import { ApiResponse } from '../utils/apiResponse';
import { createActivityLog } from '../services/activity.service';

/**
 * Create a Wiki Page
 */
export const createWikiPage = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const projectId = req.project!._id;
    const authorId = req.user!._id;
    const { title, content, parentPageId } = req.body;

    if (!title) {
      return next(new AppError('Wiki page title is required', 400));
    }

    // Verify parent page belongs to the same project
    if (parentPageId) {
      const parentPage = await WikiPage.findById(parentPageId);
      if (!parentPage || parentPage.projectId.toString() !== projectId.toString()) {
        return next(new AppError('Parent wiki page not found in this project', 400));
      }
    }

    const wikiPage = await WikiPage.create({
      title,
      content: content || '',
      projectId,
      authorId,
      parentPageId: parentPageId || undefined,
      versionHistory: [],
    });

    // Log Activity
    await createActivityLog({
      userId: authorId,
      action: 'wiki_page_created',
      description: `Created wiki page "${title}"`,
      workspaceId: req.workspace!._id,
      projectId,
      entityId: wikiPage._id,
      entityType: 'WikiPage',
    });

    return ApiResponse.success(res, wikiPage, 'Wiki page created successfully', 201);
  } catch (error) {
    next(error);
  }
};

/**
 * List all Wiki pages in a project with optional search
 */
export const getProjectWikiPages = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const projectId = req.project!._id;
    const { search, parentPageId } = req.query;

    const filter: any = { projectId };
    
    if (parentPageId !== undefined) {
      filter.parentPageId = parentPageId || null; // filter by root or specific parent
    }

    if (search) {
      filter.$or = [
        { title: { $regex: search as string, $options: 'i' } },
        { content: { $regex: search as string, $options: 'i' } },
      ];
    }

    const pages = await WikiPage.find(filter)
      .populate('authorId', 'name email avatarUrl')
      .sort({ updatedAt: -1 });

    return ApiResponse.success(res, pages, 'Wiki pages retrieved successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Get single Wiki page by ID (includes subpages)
 */
export const getWikiPageById = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const projectId = req.project!._id;
    const wikiPage = await WikiPage.findById(req.params.id)
      .populate('authorId', 'name email avatarUrl')
      .populate('versionHistory.updatedBy', 'name email');

    if (!wikiPage || wikiPage.projectId.toString() !== projectId.toString()) {
      return next(new AppError('Wiki page not found in this project', 404));
    }

    // Fetch nested subpages (pages whose parentPageId is this page's ID)
    const subpages = await WikiPage.find({ parentPageId: wikiPage._id }).select('title parentPageId updatedAt');

    return ApiResponse.success(res, {
      ...wikiPage.toObject(),
      subpages,
    }, 'Wiki page details retrieved successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Update a Wiki page (stores current state in versionHistory)
 */
export const updateWikiPage = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const projectId = req.project!._id;
    const userId = req.user!._id;
    const { title, content, parentPageId } = req.body;

    const wikiPage = await WikiPage.findById(req.params.id);
    if (!wikiPage || wikiPage.projectId.toString() !== projectId.toString()) {
      return next(new AppError('Wiki page not found in this project', 404));
    }

    // Prevent circular parent references
    if (parentPageId && parentPageId.toString() === wikiPage._id.toString()) {
      return next(new AppError('A page cannot be its own parent page', 400));
    }

    // Push previous version into history
    wikiPage.versionHistory.push({
      title: wikiPage.title,
      content: wikiPage.content,
      updatedBy: wikiPage.authorId, // uploader of previous state
      updatedAt: wikiPage.updatedAt,
    });

    if (title !== undefined) wikiPage.title = title;
    if (content !== undefined) wikiPage.content = content;
    if (parentPageId !== undefined) wikiPage.parentPageId = parentPageId || undefined;
    wikiPage.authorId = userId; // current editor becomes latest author

    await wikiPage.save();

    await createActivityLog({
      userId,
      action: 'wiki_page_updated',
      description: `Updated wiki page "${wikiPage.title}"`,
      workspaceId: req.workspace!._id,
      projectId,
      entityId: wikiPage._id,
      entityType: 'WikiPage',
    });

    return ApiResponse.success(res, wikiPage, 'Wiki page updated successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Delete a Wiki page (subpages lose their parent page link)
 */
export const deleteWikiPage = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const projectId = req.project!._id;
    const wikiPage = await WikiPage.findById(req.params.id);

    if (!wikiPage || wikiPage.projectId.toString() !== projectId.toString()) {
      return next(new AppError('Wiki page not found in this project', 404));
    }

    await WikiPage.findByIdAndDelete(wikiPage._id);

    // Update child subpages to remove parent page reference
    await WikiPage.updateMany({ parentPageId: wikiPage._id }, { $unset: { parentPageId: 1 } });

    await createActivityLog({
      userId: req.user!._id,
      action: 'wiki_page_deleted',
      description: `Deleted wiki page "${wikiPage.title}"`,
      workspaceId: req.workspace!._id,
      projectId,
      entityId: wikiPage._id,
      entityType: 'WikiPage',
    });

    return ApiResponse.success(res, null, 'Wiki page deleted successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Restore a previous version from history
 */
export const restoreWikiVersion = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const projectId = req.project!._id;
    const userId = req.user!._id;
    const { versionIndex } = req.body;

    const wikiPage = await WikiPage.findById(req.params.id);
    if (!wikiPage || wikiPage.projectId.toString() !== projectId.toString()) {
      return next(new AppError('Wiki page not found in this project', 404));
    }

    if (versionIndex === undefined || versionIndex < 0 || versionIndex >= wikiPage.versionHistory.length) {
      return next(new AppError('Invalid version history index', 400));
    }

    const versionToRestore = wikiPage.versionHistory[versionIndex];

    // Push current version state to history before restoring
    wikiPage.versionHistory.push({
      title: wikiPage.title,
      content: wikiPage.content,
      updatedBy: wikiPage.authorId,
      updatedAt: wikiPage.updatedAt,
    });

    // Restore chosen version
    wikiPage.title = versionToRestore.title;
    wikiPage.content = versionToRestore.content;
    wikiPage.authorId = userId; // restorer becomes latest author

    await wikiPage.save();

    await createActivityLog({
      userId,
      action: 'wiki_page_restored',
      description: `Restored wiki page "${wikiPage.title}" to a previous version`,
      workspaceId: req.workspace!._id,
      projectId,
      entityId: wikiPage._id,
      entityType: 'WikiPage',
    });

    return ApiResponse.success(res, wikiPage, `Restored version successfully`);
  } catch (error) {
    next(error);
  }
};
