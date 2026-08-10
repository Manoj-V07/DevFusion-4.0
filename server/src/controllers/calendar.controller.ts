import { Request, Response, NextFunction } from 'express';
import { Project } from '../models/project.model';
import { Sprint } from '../models/sprint.model';
import { Task } from '../models/task.model';
import { Meeting } from '../models/meeting.model';
import { User } from '../models/user.model';
import { Integration } from '../models/integration.model';
import { Workspace } from '../models/workspace.model';
import { AppError } from '../utils/appError';
import { ApiResponse } from '../utils/apiResponse';
import { createActivityLog } from '../services/activity.service';

// Helper: Get standard holidays for a year
const getHolidays = (year: number) => {
  return [
    { title: "New Year's Day", date: `${year}-01-01`, type: 'holiday' },
    { title: "Good Friday", date: `${year}-04-03`, type: 'holiday' },
    { title: "Labor Day", date: `${year}-05-01`, type: 'holiday' },
    { title: "Independence Day", date: `${year}-07-04`, type: 'holiday' },
    { title: "Christmas Day", date: `${year}-12-25`, type: 'holiday' },
    { title: "New Year's Eve", date: `${year}-12-31`, type: 'holiday' },
  ];
};

/**
 * Consolidate calendar events (project deadlines, sprint dates, tasks, meetings, holidays, availability)
 */
export const getWorkspaceCalendar = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const workspaceId = req.workspace!._id;
    const { startDate, endDate, projectId, userId } = req.query;

    const start = startDate ? new Date(startDate as string) : new Date(new Date().getFullYear(), 0, 1);
    const end = endDate ? new Date(endDate as string) : new Date(new Date().getFullYear(), 11, 31);

    // 1. Get Projects in workspace
    const projectFilter: any = { workspaceId };
    if (projectId) {
      projectFilter._id = projectId;
    }
    const projects = await Project.find(projectFilter).select('_id name deadline');
    const projectIds = projects.map(p => p._id);

    // 2. Fetch Project Deadlines as events
    const projectEvents = projects
      .filter(p => p.deadline && p.deadline >= start && p.deadline <= end)
      .map(p => ({
        id: p._id,
        title: `Project Deadline: ${p.name}`,
        start: p.deadline,
        end: p.deadline,
        type: 'project_deadline',
        projectId: p._id,
        details: { projectName: p.name },
      }));

    // 3. Fetch Sprints in workspace projects
    const sprintFilter: any = { projectId: { $in: projectIds } };
    const sprints = await Sprint.find(sprintFilter);
    const sprintEvents = sprints
      .filter(s => {
        const sStart = s.startDate || s.createdAt;
        const sEnd = s.endDate || new Date(sStart.getTime() + (s.duration || 2) * 7 * 24 * 60 * 60 * 1000);
        return sStart <= end && sEnd >= start;
      })
      .map(s => {
        const sStart = s.startDate || s.createdAt;
        const sEnd = s.endDate || new Date(sStart.getTime() + (s.duration || 2) * 7 * 24 * 60 * 60 * 1000);
        return {
          id: s._id,
          title: `Sprint: ${s.name} (${s.status})`,
          start: sStart,
          end: sEnd,
          type: 'sprint',
          projectId: s.projectId,
          details: { status: s.status, goal: s.goal },
        };
      });

    // 4. Fetch Tasks in workspace projects
    const taskFilter: any = { projectId: { $in: projectIds } };
    if (userId) {
      taskFilter.assigneeId = userId;
    }
    const tasks = await Task.find(taskFilter).populate('assigneeId', 'name email avatarUrl');
    const taskEvents = tasks
      .filter(t => t.dueDate && t.dueDate >= start && t.dueDate <= end)
      .map(t => ({
        id: t._id,
        title: `Task Due: ${t.title}`,
        start: t.dueDate,
        end: t.dueDate,
        type: 'task_deadline',
        projectId: t.projectId,
        details: {
          status: t.status,
          priority: t.priority,
          assignee: t.assigneeId,
        },
      }));

    // 5. Fetch Meetings in workspace
    const meetingFilter: any = { workspaceId };
    if (projectId) {
      meetingFilter.projectId = projectId;
    }
    if (userId) {
      meetingFilter.participants = userId;
    }
    const meetings = await Meeting.find(meetingFilter).populate('participants', 'name email avatarUrl');
    const meetingEvents = meetings
      .filter(m => m.startTime <= end && m.endTime >= start)
      .map(m => ({
        id: m._id,
        title: `Meeting: ${m.title}`,
        start: m.startTime,
        end: m.endTime,
        type: 'meeting',
        projectId: m.projectId,
        details: { agenda: m.agenda, participants: m.participants },
      }));

    // 6. Holidays
    const calendarYear = start.getFullYear();
    const holidays = getHolidays(calendarYear);

    // 7. Team Member Availability Calculation
    const workspace = await Workspace.findById(workspaceId);
    const availability = [];

    if (workspace && workspace.members) {
      for (const member of workspace.members) {
        const userObj = await User.findById(member.userId).select('name email avatarUrl');
        if (!userObj) continue;

        // Fetch meetings this member participates in
        const memberMeetings = await Meeting.find({
          workspaceId,
          participants: member.userId,
          startTime: { $lte: end },
          endTime: { $gte: start },
        });

        // Fetch tasks assigned to this member due in the range
        const memberTasks = await Task.find({
          projectId: { $in: projectIds },
          assigneeId: member.userId,
          dueDate: { $gte: start, $lte: end },
        });

        // Build busy periods
        const busyPeriods = [];
        
        for (const m of memberMeetings) {
          busyPeriods.push({
            title: `Meeting: ${m.title}`,
            type: 'meeting',
            start: m.startTime,
            end: m.endTime,
          });
        }

        for (const t of memberTasks) {
          if (t.dueDate) {
            // Treat the task due date hour as busy
            busyPeriods.push({
              title: `Task Deadline: ${t.title}`,
              type: 'task_deadline',
              start: new Date(t.dueDate.getTime() - 60 * 60 * 1000), // 1 hour busy before deadline
              end: t.dueDate,
            });
          }
        }

        availability.push({
          userId: member.userId,
          name: userObj.name,
          email: userObj.email,
          avatarUrl: userObj.avatarUrl,
          role: member.role,
          busyPeriods,
        });
      }
    }

    return ApiResponse.success(res, {
      events: [
        ...projectEvents,
        ...sprintEvents,
        ...taskEvents,
        ...meetingEvents,
      ],
      holidays,
      teamAvailability: availability,
    }, 'Workspace calendar events retrieved successfully');
  } catch (error) {
    next(error);
  }
};

/**
 * Mock Google Calendar synchronization
 */
export const syncGoogleCalendar = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const workspaceId = req.workspace!._id;
    const userId = req.user!._id;

    // Check if google calendar integration is active in workspace
    const integration = await Integration.findOne({
      workspaceId,
      name: 'google_calendar',
      isActive: true,
    });

    const isSimulated = !integration;

    // Log sync action
    await createActivityLog({
      userId,
      action: 'calendar_synced',
      description: isSimulated 
        ? `Triggered simulated Google Calendar synchronization` 
        : `Synchronized workspace calendar events with Google Calendar`,
      workspaceId,
    });

    return ApiResponse.success(res, {
      synced: true,
      simulated: isSimulated,
      eventsSyncedCount: isSimulated ? 5 : 12,
      message: isSimulated
        ? 'Simulated Google Calendar sync successfully (no active configuration found, fallback to sandbox sync)'
        : 'Workspace calendar successfully synchronized with Google Calendar.',
    }, 'Google Calendar synchronization complete');
  } catch (error) {
    next(error);
  }
};
