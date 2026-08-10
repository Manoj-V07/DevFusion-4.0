import { Request, Response, NextFunction } from 'express';
import { Project } from '../models/project.model';
import { Task } from '../models/task.model';
import { User } from '../models/user.model';
import { WikiPage } from '../models/wikiPage.model';
import { Message } from '../models/message.model';
import { Attachment } from '../models/attachment.model';
import { ApiResponse } from '../utils/apiResponse';

/**
 * Universal search across Projects, Tasks, Members, Wiki Pages, Messages, and Files
 */
export const globalSearch = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const workspaceId = req.workspace!._id;
    const q = req.query.q as string;

    if (!q || q.trim() === '') {
      return ApiResponse.success(res, {
        projects: [],
        tasks: [],
        members: [],
        wikiPages: [],
        messages: [],
        files: [],
      }, 'Empty search query');
    }

    const regex = new RegExp(q, 'i');

    // 1. Projects Search
    const projects = await Project.find({
      workspaceId,
      $or: [{ name: regex }, { description: regex }],
    }).select('_id name description status priority deadline');
    const projectIds = projects.map((p) => p._id);

    // If no projects in workspace, we query matching project ids in the workspace separately
    const allWorkspaceProjects = await Project.find({ workspaceId }).select('_id');
    const workspaceProjectIds = allWorkspaceProjects.map((p) => p._id);

    // 2. Tasks Search
    const tasks = await Task.find({
      projectId: { $in: workspaceProjectIds },
      $or: [{ title: regex }, { description: regex }],
    })
      .populate('assigneeId', 'name email avatarUrl')
      .populate('projectId', 'name')
      .select('_id title description status priority dueDate storyPoints projectId assigneeId');

    // 3. Members Search
    // Get workspace member User IDs
    const memberIds = req.workspace!.members.map((m) => m.userId);
    const members = await User.find({
      _id: { $in: memberIds },
      $or: [{ name: regex }, { email: regex }],
    }).select('_id name email avatarUrl role status');

    // 4. Wiki Pages Search
    const wikiPages = await WikiPage.find({
      projectId: { $in: workspaceProjectIds },
      $or: [{ title: regex }, { content: regex }],
    }).select('_id title content projectId parentPageId updatedAt');

    // 5. Messages Search
    const messages = await Message.find({
      workspaceId,
      content: regex,
    })
      .populate('senderId', 'name email avatarUrl')
      .select('_id senderId channelId content createdAt');

    // 6. Files / Attachments Search
    const files = await Attachment.find({
      projectId: { $in: workspaceProjectIds },
      fileName: regex,
    }).select('_id fileName fileUrl fileType fileSize isFolder parentFolderId projectId');

    return ApiResponse.success(res, {
      projects,
      tasks,
      members,
      wikiPages,
      messages,
      files,
    }, 'Global search results retrieved successfully');
  } catch (error) {
    next(error);
  }
};
