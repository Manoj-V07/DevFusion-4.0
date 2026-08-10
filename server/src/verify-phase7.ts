import mongoose from 'mongoose';
import { User } from './models/user.model';
import { Workspace } from './models/workspace.model';
import { Project } from './models/project.model';
import { Sprint } from './models/sprint.model';
import { Task } from './models/task.model';
import { Meeting } from './models/meeting.model';
import { Organization } from './models/organization.model';
import { WikiPage } from './models/wikiPage.model';
import { Attachment } from './models/attachment.model';
import { TimeLog } from './models/timeLog.model';

const MONGO_URI = 'mongodb://127.0.0.1:27017/devfusion';
const API_BASE = 'http://127.0.0.1:5000/api/v1';

async function runTests() {
  console.log('🔄 Connecting to MongoDB...');
  await mongoose.connect(MONGO_URI);
  console.log('🔌 Connected to MongoDB.');

  const ownerEmail = 'owner-phase7@devfusion.com';
  const pmEmail = 'pm-phase7@devfusion.com';
  const memberEmail = 'member-phase7@devfusion.com';
  const testPassword = 'SecurePassword123!';

  // 1. Cleanup
  console.log('🧹 Cleaning up old test data...');
  if (mongoose.connection.db) {
    await mongoose.connection.db.dropCollection('workspaces').catch(() => {});
  }
  await User.deleteMany({ email: { $in: [ownerEmail, pmEmail, memberEmail] } });
  await Organization.deleteMany({ name: 'Phase 7 Org' });
  await Project.deleteMany({ name: 'Phase 7 Test Project' });
  await WikiPage.deleteMany({});
  await Attachment.deleteMany({});
  await TimeLog.deleteMany({});
  await Meeting.deleteMany({});
  console.log('🧹 Cleanup complete.');

  // 2. Register & Verify Users
  const registerUser = async (name: string, email: string) => {
    const regRes = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password: testPassword }),
    });
    const regData = (await regRes.json()) as any;
    if (!regData.success) throw new Error(`Registration failed for ${email}`);
    
    // Auto verify email in DB
    await User.updateOne({ email }, { $set: { emailVerified: true } });
    
    // Login
    const loginRes = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: testPassword }),
    });
    const loginData = (await loginRes.json()) as any;
    return loginData.data.accessToken;
  };

  console.log('👥 Registering and logging in test users...');
  const ownerToken = await registerUser('Workspace Owner', ownerEmail);
  const pmToken = await registerUser('Project Manager', pmEmail);
  const memberToken = await registerUser('Team Member', memberEmail);
  console.log('🔑 Tokens retrieved successfully.');

  const ownerUser = await User.findOne({ email: ownerEmail });
  const pmUser = await User.findOne({ email: pmEmail });
  const memberUser = await User.findOne({ email: memberEmail });

  // 3. Create Organization
  const org = await Organization.create({
    name: 'Phase 7 Org',
    slug: 'phase-7-org',
    ownerId: ownerUser!._id,
  });

  // 4. Create Workspace with owner
  console.log('🏢 Creating workspace...');
  const createWsRes = await fetch(`${API_BASE}/workspaces`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${ownerToken}`,
    },
    body: JSON.stringify({
      name: 'Phase 7 Workspace',
      organizationId: org._id,
    }),
  });
  const createWsData = (await createWsRes.json()) as any;
  if (!createWsData.success) throw new Error('Workspace creation failed: ' + JSON.stringify(createWsData));
  const workspaceId = createWsData.data._id;
  console.log(`✅ Workspace created with ID: ${workspaceId}`);

  // Add PM and Member to workspace
  await Workspace.updateOne(
    { _id: workspaceId },
    {
      $push: {
        members: [
          { userId: pmUser!._id, role: 'project_manager', joinedAt: new Date() },
          { userId: memberUser!._id, role: 'team_member', joinedAt: new Date() },
        ],
      },
    }
  );
  console.log('👥 PM and Member added to Workspace.');

  // 5. Create Project
  console.log('📁 Creating project...');
  const createProjRes = await fetch(`${API_BASE}/workspaces/${workspaceId}/projects`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${ownerToken}`,
    },
    body: JSON.stringify({
      name: 'Phase 7 Test Project',
      description: 'Project to test Documentation, Files, Meetings & Time Tracking',
      deadline: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      members: [pmUser!._id.toString(), memberUser!._id.toString()],
    }),
  });
  const createProjData = (await createProjRes.json()) as any;
  if (!createProjData.success) throw new Error('Project creation failed: ' + JSON.stringify(createProjData));
  const projectId = createProjData.data._id;
  console.log(`✅ Project created with ID: ${projectId}`);

  // 6. Wiki Testing
  console.log('\n--- 📚 Wiki System Tests ---');
  
  // Create Root Page
  console.log('➕ Creating Root Wiki Page...');
  const createWiki1 = await fetch(`${API_BASE}/workspaces/${workspaceId}/projects/${projectId}/wiki`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${pmToken}`,
    },
    body: JSON.stringify({
      title: 'DevFusion Guide',
      content: 'This guide covers project coding specifications.',
    }),
  });
  const wiki1Data = (await createWiki1.json()) as any;
  console.log('Root Wiki Page status:', createWiki1.status);
  const wikiRootId = wiki1Data.data._id;

  // Create Nested Page
  console.log('➕ Creating Sub Wiki Page...');
  const createWiki2 = await fetch(`${API_BASE}/workspaces/${workspaceId}/projects/${projectId}/wiki`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${pmToken}`,
    },
    body: JSON.stringify({
      title: 'Coding Guidelines',
      content: 'Nested subpage for formatting rules.',
      parentPageId: wikiRootId,
    }),
  });
  const wiki2Data = (await createWiki2.json()) as any;
  console.log('Subpage Wiki status:', createWiki2.status);
  const wikiSubId = wiki2Data.data._id;

  // Text search Wiki pages
  console.log('🔍 Testing Wiki search for "guidelines"...');
  const searchWiki = await fetch(`${API_BASE}/workspaces/${workspaceId}/projects/${projectId}/wiki?search=guidelines`, {
    headers: { 'Authorization': `Bearer ${memberToken}` },
  });
  const searchWikiData = (await searchWiki.json()) as any;
  console.log('Search Wiki status:', searchWiki.status, 'Search results count:', searchWikiData.data.length);
  if (searchWikiData.data.length === 0) throw new Error('Wiki page search failed');

  // Update Page (generates version history)
  console.log('✏️ Updating Root Wiki Page to trigger versioning...');
  const updateWiki = await fetch(`${API_BASE}/workspaces/${workspaceId}/projects/${projectId}/wiki/${wikiRootId}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${pmToken}`,
    },
    body: JSON.stringify({
      content: 'Updated content: This guide now covers Phase 7 deliverables.',
    }),
  });
  const updateWikiData = (await updateWiki.json()) as any;
  console.log('Update status:', updateWiki.status, 'Version history length:', updateWikiData.data.versionHistory.length);
  if (updateWikiData.data.versionHistory.length !== 1) throw new Error('Wiki page version history did not update');

  // Restore previous version
  console.log('🔄 Restoring Root Wiki Page to Version 0...');
  const restoreWiki = await fetch(`${API_BASE}/workspaces/${workspaceId}/projects/${projectId}/wiki/${wikiRootId}/restore`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${pmToken}`,
    },
    body: JSON.stringify({ versionIndex: 0 }),
  });
  const restoreWikiData = (await restoreWiki.json()) as any;
  console.log('Restore status:', restoreWiki.status, 'Restored content:', restoreWikiData.data.content);
  if (!restoreWikiData.data.content.includes('coding specifications')) {
    throw new Error('Wiki page restore to version 0 failed');
  }

  // 7. File Drive Testing
  console.log('\n--- 📁 File Drive Tests ---');
  
  // Create Folder
  console.log('➕ Creating a Folder directory...');
  const folderRes = await fetch(`${API_BASE}/workspaces/${workspaceId}/projects/${projectId}/files`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${pmToken}`,
    },
    body: JSON.stringify({
      fileName: 'Design Assets',
      isFolder: true,
    }),
  });
  const folderData = (await folderRes.json()) as any;
  console.log('Folder status:', folderRes.status, 'Folder ID:', folderData.data._id);
  const folderId = folderData.data._id;

  // Create File inside Folder
  console.log('➕ Uploading a file inside Folder directory...');
  const fileRes = await fetch(`${API_BASE}/workspaces/${workspaceId}/projects/${projectId}/files`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${pmToken}`,
    },
    body: JSON.stringify({
      fileName: 'architecture_diagram.png',
      isFolder: false,
      fileType: 'image/png',
      fileSize: 204850,
      parentFolderId: folderId,
    }),
  });
  const fileData = (await fileRes.json()) as any;
  console.log('File status:', fileRes.status, 'File ID:', fileData.data._id);
  const fileId = fileData.data._id;

  // Upload new version of File
  console.log('✏️ Uploading a new version of file...');
  const versionRes = await fetch(`${API_BASE}/workspaces/${workspaceId}/projects/${projectId}/files/${fileId}/version`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${pmToken}`,
    },
    body: JSON.stringify({
      fileUrl: 'https://s3.amazonaws.com/devfusion-bucket/v2_architecture_diagram.png',
      fileSize: 310500,
    }),
  });
  const versionData = (await versionRes.json()) as any;
  console.log('New Version status:', versionRes.status, 'Version history count:', versionData.data.versionHistory.length);
  if (versionData.data.versionHistory.length !== 1) throw new Error('File version history did not update');

  // List folder contents
  console.log('🔍 Listing folder contents...');
  const listFiles = await fetch(`${API_BASE}/workspaces/${workspaceId}/projects/${projectId}/files?parentFolderId=${folderId}`, {
    headers: { 'Authorization': `Bearer ${memberToken}` },
  });
  const listFilesData = (await listFiles.json()) as any;
  console.log('List files status:', listFiles.status, 'Items count:', listFilesData.data.length);
  if (listFilesData.data.length !== 1) throw new Error('Listing directory contents failed');

  // 8. Meetings Testing
  console.log('\n--- 🤝 Meeting Management Tests ---');
  
  // Create Meeting
  console.log('➕ Creating a Meeting...');
  const meetingRes = await fetch(`${API_BASE}/workspaces/${workspaceId}/meetings`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${pmToken}`,
    },
    body: JSON.stringify({
      title: 'DevFusion Phase 7 Launch',
      agenda: 'Discuss collaborative Wiki, Drive, and Timesheets',
      startTime: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(), // 2 hours from now
      endTime: new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString(),
      participants: [pmUser!._id, memberUser!._id],
      actionItems: ['Review wiki schema', 'Build automated tests'],
      projectId,
    }),
  });
  const meetingData = (await meetingRes.json()) as any;
  console.log('Create meeting status:', meetingRes.status);
  const meetingId = meetingData.data._id;

  // List Meetings
  console.log('🔍 Listing meetings...');
  const listMeetings = await fetch(`${API_BASE}/workspaces/${workspaceId}/meetings`, {
    headers: { 'Authorization': `Bearer ${memberToken}` },
  });
  const listMeetingsData = (await listMeetings.json()) as any;
  console.log('List meetings status:', listMeetings.status, 'Meetings count:', listMeetingsData.data.length);
  if (listMeetingsData.data.length === 0) throw new Error('Listing meetings failed');

  // 9. Time Tracking Testing
  console.log('\n--- ⏱️ Time Tracking Tests ---');
  
  // Create task to log time against
  const taskRes = await fetch(`${API_BASE}/workspaces/${workspaceId}/projects/${projectId}/tasks`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${pmToken}`,
    },
    body: JSON.stringify({
      title: 'Wiki page versioning',
      storyPoints: 3,
      assigneeId: memberUser!._id,
      status: 'todo',
    }),
  });
  const taskData = (await taskRes.json()) as any;
  const taskId = taskData.data._id;

  // Start Timer
  console.log('⏱️ Starting timer on task...');
  const timerStart = await fetch(`${API_BASE}/workspaces/${workspaceId}/projects/${projectId}/tasks/${taskId}/time-logs/start`, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${memberToken}` },
  });
  const timerStartData = (await timerStart.json()) as any;
  console.log('Timer start status:', timerStart.status);
  if (timerStart.status !== 201) throw new Error('Timer failed to start');

  // Start concurrent timer (should fail)
  console.log('⏱️ Trying to start concurrent timer...');
  const timerStartFail = await fetch(`${API_BASE}/workspaces/${workspaceId}/projects/${projectId}/tasks/${taskId}/time-logs/start`, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${memberToken}` },
  });
  const timerStartFailData = (await timerStartFail.json()) as any;
  console.log(`Concurrent timer start status: ${timerStartFail.status} (Expected: 400). Message: ${timerStartFailData.message}`);
  if (timerStartFail.status !== 400) throw new Error('Concurrent active timers check failed');

  // Stop Timer (we wait 1 second to log a duration)
  await new Promise(resolve => setTimeout(resolve, 1000));
  console.log('⏱️ Stopping timer...');
  const timerStop = await fetch(`${API_BASE}/workspaces/${workspaceId}/projects/${projectId}/tasks/${taskId}/time-logs/stop`, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${memberToken}` },
  });
  const timerStopData = (await timerStop.json()) as any;
  console.log('Timer stop status:', timerStop.status, 'Logged duration (seconds):', timerStopData.data.durationSeconds);
  if (timerStopData.data.durationSeconds <= 0) throw new Error('Stopping active timer failed');

  // Log Time Manually
  console.log('✍️ Logging time manually...');
  const manualLog = await fetch(`${API_BASE}/workspaces/${workspaceId}/projects/${projectId}/tasks/${taskId}/time-logs/manual`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${memberToken}`,
    },
    body: JSON.stringify({
      durationSeconds: 7200, // 2 hours
      description: 'Built wiki and file controllers',
    }),
  });
  const manualLogData = (await manualLog.json()) as any;
  console.log('Manual log status:', manualLog.status, 'Logged duration (seconds):', manualLogData.data.durationSeconds);

  // Fetch Task logs
  const taskLogs = await fetch(`${API_BASE}/workspaces/${workspaceId}/projects/${projectId}/tasks/${taskId}/time-logs`, {
    headers: { 'Authorization': `Bearer ${memberToken}` },
  });
  const taskLogsData = (await taskLogs.json()) as any;
  console.log('Retrieve task time logs status:', taskLogs.status, 'Logs count:', taskLogsData.data.length);
  if (taskLogsData.data.length !== 2) throw new Error('Time logs retrieval count mismatch');

  // Fetch timesheet report for workspace
  console.log('📊 Fetching timesheet report as manager...');
  const reportRes = await fetch(`${API_BASE}/workspaces/${workspaceId}/time-logs/report`, {
    headers: { 'Authorization': `Bearer ${pmToken}` },
  });
  const reportData = (await reportRes.json()) as any;
  console.log('Report API status:', reportRes.status);
  console.log('Total hours logged:', reportData.data.summary.totalHours);
  console.log('Average hours per member:', reportData.data.summary.averageHoursPerMember);
  console.log('Hours by Project distribution count:', reportData.data.hoursByProject.length);
  console.log('Hours by Member distribution count:', reportData.data.hoursByMember.length);

  if (reportData.data.summary.totalHours <= 0) {
    throw new Error('Timesheet report total hours calculation is incorrect');
  }

  console.log('\n🎉 ALL PHASE 7 ENDPOINTS TESTED AND VERIFIED SUCCESSFULLY!');
  process.exit(0);
}

runTests().catch(err => {
  console.error('❌ Tests failed with error:', err);
  process.exit(1);
});
