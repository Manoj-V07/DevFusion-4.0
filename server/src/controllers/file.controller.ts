import { Request, Response, NextFunction } from 'express';
import { Attachment } from '../models/attachment.model';
import { AppError } from '../utils/appError';
import { ApiResponse } from '../utils/apiResponse';
import { createActivityLog } from '../services/activity.service';

/**
 * Create a File or Folder in Project Drive
 */
export const createFileOrFolder = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const projectId = req.project!._id;
    const uploaderId = req.user!._id;
    const { fileName, isFolder, parentFolderId, fileUrl, fileType, fileSize, taskId } = req.body;

    if (!fileName) {
      return next(new AppError('File/Folder name is required', 400));
    }

    // Verify parent folder exists and is actually a folder
    if (parentFolderId) {
      const parent = await Attachment.findById(parentFolderId);
      if (!parent || parent.projectId?.toString() !== projectId.toString()) {
        return next(new AppError('Parent folder not found in this project', 404));
      }
      if (!parent.isFolder) {
        return next(new AppError('Parent directory specified is not a folder', 400));
      }
    }

    let attachment;

    if (isFolder) {
      attachment = await Attachment.create({
        fileName,
        fileUrl: 'dir://folder', // dummy url for folder directory
        fileType: 'folder',
        fileSize: 0,
        projectId,
        uploaderId,
        isFolder: true,
        parentFolderId: parentFolderId || undefined,
        taskId: taskId || undefined,
      });
    } else {
      // Create actual file (mock upload if fileUrl not provided)
      const mockUrl = fileUrl || `https://s3.amazonaws.com/devfusion-bucket/${Math.random().toString(36).substring(2)}-${fileName}`;
      attachment = await Attachment.create({
        fileName,
        fileUrl: mockUrl,
        fileType: fileType || 'application/octet-stream',
        fileSize: fileSize || 1024, // default 1KB
        projectId,
        uploaderId,
        isFolder: false,
        parentFolderId: parentFolderId || undefined,
        taskId: taskId || undefined,
      });
    }

    // Log Activity
    await createActivityLog({
      userId: uploaderId,
      action: isFolder ? 'folder_created' : 'file_uploaded',
      description: isFolder ? `Created folder "${fileName}" in project drive` : `Uploaded file "${fileName}"`,
      workspaceId: req.workspace!._id,
      projectId,
      entityId: attachment._id,
      entityType: 'Attachment',
    });

    return ApiResponse.success(res, attachment, isFolder ? 'Folder created successfully' : 'File uploaded successfully', 201);
  } catch (error) {
    next(error);
  }
};

/**
 * List files and folders in a directory
 */
export const listFiles = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const projectId = req.project!._id;
    const { parentFolderId, taskId } = req.query;

    const filter: any = { projectId };

    // Filter by task if provided, otherwise filter by parent directory structure
    if (taskId) {
      filter.taskId = taskId;
    } else {
      if (parentFolderId) {
        filter.parentFolderId = parentFolderId;
      } else {
        filter.parentFolderId = { $exists: false }; // root level items
      }
    }

    const items = await Attachment.find(filter)
      .populate('uploaderId', 'name email avatarUrl')
      .sort({ isFolder: -1, fileName: 1 }); // list folders first

    return ApiResponse.success(res, items, 'Files retrieved successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Upload new file version (file version history tracker)
 */
export const uploadNewVersion = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const projectId = req.project!._id;
    const userId = req.user!._id;
    const { fileUrl, fileSize } = req.body;

    if (!fileUrl) {
      return next(new AppError('fileUrl is required to upload a new version', 400));
    }

    const attachment = await Attachment.findById(req.params.id);
    if (!attachment || attachment.projectId?.toString() !== projectId.toString()) {
      return next(new AppError('File not found in this project', 404));
    }

    if (attachment.isFolder) {
      return next(new AppError('Cannot upload versions for a folder directory', 400));
    }

    // Push current details to version history
    attachment.versionHistory.push({
      fileUrl: attachment.fileUrl,
      fileSize: attachment.fileSize,
      uploaderId: attachment.uploaderId,
      updatedAt: attachment.updatedAt,
    });

    // Update active details
    attachment.fileUrl = fileUrl;
    attachment.fileSize = fileSize || 1024;
    attachment.uploaderId = userId;

    await attachment.save();

    await createActivityLog({
      userId,
      action: 'file_version_added',
      description: `Uploaded a new version of file "${attachment.fileName}"`,
      workspaceId: req.workspace!._id,
      projectId,
      entityId: attachment._id,
      entityType: 'Attachment',
    });

    return ApiResponse.success(res, attachment, 'New file version uploaded successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Delete a file or folder directory
 */
export const deleteFileOrFolder = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const projectId = req.project!._id;
    const attachment = await Attachment.findById(req.params.id);

    if (!attachment || attachment.projectId?.toString() !== projectId.toString()) {
      return next(new AppError('File/Folder not found in this project', 404));
    }

    await Attachment.findByIdAndDelete(attachment._id);

    // If folder, update immediate child attachments to root level
    if (attachment.isFolder) {
      await Attachment.updateMany(
        { parentFolderId: attachment._id },
        { $unset: { parentFolderId: 1 } }
      );
    }

    await createActivityLog({
      userId: req.user!._id,
      action: attachment.isFolder ? 'folder_deleted' : 'file_deleted',
      description: attachment.isFolder ? `Deleted folder "${attachment.fileName}"` : `Deleted file "${attachment.fileName}"`,
      workspaceId: req.workspace!._id,
      projectId,
      entityId: attachment._id,
      entityType: 'Attachment',
    });

    return ApiResponse.success(res, null, attachment.isFolder ? 'Folder deleted successfully' : 'File deleted successfully');
  } catch (error) {
    next(error);
  }
};
