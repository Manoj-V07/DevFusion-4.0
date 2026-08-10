import mongoose from 'mongoose';
import { User } from './models/user.model';
import { Workspace } from './models/workspace.model';
import { Project } from './models/project.model';
import { Sprint } from './models/sprint.model';
import { Task } from './models/task.model';
import { Meeting } from './models/meeting.model';
import { Organization } from './models/organization.model';

const MONGO_URI = 'mongodb://127.0.0.1:27017/devfusion';
const API_BASE = 'http://127.0.0.1:5000/api/v1';

async function runTests() {
  console.log('🔄 Connecting to MongoDB...');
  await mongoose.connect(MONGO_URI);
  console.log('🔌 Connected to MongoDB.');

  const ownerEmail = 'owner-phase6@devfusion.com';
  const pmEmail = 'pm-phase6@devfusion.com';
  const memberEmail = 'member-phase6@devfusion.com';
  const testPassword = 'SecurePassword123!';

  // 1. Cleanup
  console.log('🧹 Cleaning up old test data...');
  await User.deleteMany({ email: { $in: [ownerEmail, pmEmail, memberEmail] } });
  await Organization.deleteMany({ name: 'Phase 6 Org' });
  await Workspace.deleteMany({ name: 'Phase 6 Workspace' });
  await Project.deleteMany({ name: 'Sprint Test Project' });
  await Sprint.deleteMany({ name: { $regex: 'Sprint' } });
  await Task.deleteMany({ title: { $in: ['Build Sprint Controllers', 'Build Calendar consolidated view', 'Write verify-phase6 script'] } });
  await Meeting.deleteMany({ title: 'Phase 6 Demo Meeting' });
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
    name: 'Phase 6 Org',
    slug: 'phase-6-org',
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
      name: 'Phase 6 Workspace',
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
      name: 'Sprint Test Project',
      description: 'Project to test Sprint and Calendar features',
      deadline: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(), // 30 days deadline
      members: [pmUser!._id.toString(), memberUser!._id.toString()],
    }),
  });
  const createProjData = (await createProjRes.json()) as any;
  if (!createProjData.success) throw new Error('Project creation failed: ' + JSON.stringify(createProjData));
  const projectId = createProjData.data._id;
  console.log(`✅ Project created with ID: ${projectId}`);

  // 6. Sprint CRUD Tests
  console.log('\n--- 🏃 Sprint CRUD Tests ---');
  
  // Create Sprint 1 (Planned)
  console.log('➕ Creating Sprint 1...');
  const sprint1Res = await fetch(`${API_BASE}/workspaces/${workspaceId}/projects/${projectId}/sprints`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${pmToken}`,
    },
    body: JSON.stringify({
      name: 'Sprint 1 - Foundations',
      goal: 'Implement Phase 6 APIs',
      duration: 2,
      capacity: 20,
    }),
  });
  const sprint1Data = (await sprint1Res.json()) as any;
  console.log('Sprint 1 creation response:', sprint1Res.status, JSON.stringify(sprint1Data));
  if (sprint1Res.status !== 201) throw new Error('Failed to create Sprint 1');
  const sprint1Id = sprint1Data.data._id;

  // Create Sprint 2 (Planned)
  console.log('➕ Creating Sprint 2...');
  const sprint2Res = await fetch(`${API_BASE}/workspaces/${workspaceId}/projects/${projectId}/sprints`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${pmToken}`,
    },
    body: JSON.stringify({
      name: 'Sprint 2 - polish',
      goal: 'UI components integration',
      duration: 1,
      capacity: 15,
    }),
  });
  const sprint2Data = (await sprint2Res.json()) as any;
  const sprint2Id = sprint2Data.data._id;

  // List Sprints
  console.log('🔍 Listing Sprints...');
  const listRes = await fetch(`${API_BASE}/workspaces/${workspaceId}/projects/${projectId}/sprints`, {
    headers: { 'Authorization': `Bearer ${memberToken}` },
  });
  const listData = (await listRes.json()) as any;
  console.log(`Found ${listData.data.length} sprints. Status: ${listRes.status}`);
  if (listData.data.length !== 2) throw new Error('Sprint list length mismatch');

  // Update Sprint details
  console.log('✏️ Updating Sprint 1...');
  const updateRes = await fetch(`${API_BASE}/workspaces/${workspaceId}/projects/${projectId}/sprints/${sprint1Id}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${pmToken}`,
    },
    body: JSON.stringify({
      goal: 'Implement all sprint lifecycle endpoints and verify them',
    }),
  });
  const updateData = (await updateRes.json()) as any;
  console.log('Sprint 1 updated goal:', updateData.data.goal);

  // 7. Transition Tasks to Sprint Tests
  console.log('\n--- 🔄 Task Transition Tests ---');
  // Create tasks in project
  const createTask = async (title: string, storyPoints: number, priority: string = 'medium', dueDate?: string) => {
    const taskRes = await fetch(`${API_BASE}/workspaces/${workspaceId}/projects/${projectId}/tasks`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${pmToken}`,
      },
      body: JSON.stringify({
        title,
        storyPoints,
        priority,
        dueDate,
        assigneeId: memberUser!._id,
        status: 'todo',
      }),
    });
    const taskData = (await taskRes.json()) as any;
    if (taskRes.status !== 201) throw new Error(`Task creation failed for "${title}": ` + JSON.stringify(taskData));
    return taskData.data;
  };

  console.log('Creating test tasks...');
  const task1 = await createTask('Build Sprint Controllers', 5, 'medium');
  const task2 = await createTask('Build Calendar consolidated view', 8, 'high', new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString());
  const task3 = await createTask('Write verify-phase6 script', 3, 'low');
  
  // Transition tasks 1 & 2 to Sprint 1
  console.log(`Moving tasks "${task1.title}" and "${task2.title}" into Sprint 1...`);
  const transitionRes = await fetch(`${API_BASE}/workspaces/${workspaceId}/projects/${projectId}/sprints/${sprint1Id}/tasks`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${pmToken}`,
    },
    body: JSON.stringify({
      taskIds: [task1._id, task2._id],
    }),
  });
  console.log('Transition Response status:', transitionRes.status);
  
  // Verify tasks are now in sprint 1
  const checkSprintRes = await fetch(`${API_BASE}/workspaces/${workspaceId}/projects/${projectId}/sprints/${sprint1Id}`, {
    headers: { 'Authorization': `Bearer ${memberToken}` },
  });
  const checkSprintData = (await checkSprintRes.json()) as any;
  console.log(`Sprint 1 contains ${checkSprintData.data.tasks.length} tasks (Expected: 2)`);
  if (checkSprintData.data.tasks.length !== 2) throw new Error('Tasks were not correctly assigned to Sprint 1');

  // Test removing a task from sprint back to backlog
  console.log(`Removing task "${task1.title}" from Sprint 1...`);
  const removeRes = await fetch(`${API_BASE}/workspaces/${workspaceId}/projects/${projectId}/sprints/${sprint1Id}/remove-tasks`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${pmToken}`,
    },
    body: JSON.stringify({
      taskIds: [task1._id],
    }),
  });
  console.log('Remove from sprint response status:', removeRes.status);

  // Verify task 1 is removed, but task 2 is still in sprint
  const checkSprintRes2 = await fetch(`${API_BASE}/workspaces/${workspaceId}/projects/${projectId}/sprints/${sprint1Id}`, {
    headers: { 'Authorization': `Bearer ${memberToken}` },
  });
  const checkSprintData2 = (await checkSprintRes2.json()) as any;
  console.log(`Sprint 1 now contains ${checkSprintData2.data.tasks.length} tasks (Expected: 1)`);
  if (checkSprintData2.data.tasks.length !== 1) throw new Error('Task was not removed from sprint');

  // Re-add task 1 to sprint for analytics testing
  await fetch(`${API_BASE}/workspaces/${workspaceId}/projects/${projectId}/sprints/${sprint1Id}/tasks`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${pmToken}`,
    },
    body: JSON.stringify({ taskIds: [task1._id] }),
  });

  // 8. Sprint Lifecycle: Start Sprint
  console.log('\n--- 🚀 Sprint Lifecycle: Start Sprint ---');
  const startRes = await fetch(`${API_BASE}/workspaces/${workspaceId}/projects/${projectId}/sprints/${sprint1Id}/start`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${pmToken}`,
    },
    body: JSON.stringify({
      startDate: new Date().toISOString(),
    }),
  });
  const startData = (await startRes.json()) as any;
  console.log('Start Sprint status:', startRes.status, 'New Sprint Status:', startData.data.status);
  if (startData.data.status !== 'active') throw new Error('Sprint did not start successfully');

  // Try to start sprint 2 while sprint 1 is active (should fail)
  console.log('Trying to start Sprint 2 while Sprint 1 is active...');
  const startResFail = await fetch(`${API_BASE}/workspaces/${workspaceId}/projects/${projectId}/sprints/${sprint2Id}/start`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${pmToken}`,
    },
  });
  const startDataFail = (await startResFail.json()) as any;
  console.log(`Attempt response code: ${startResFail.status} (Expected: 400). Message: ${startDataFail.message}`);
  if (startResFail.status !== 400) throw new Error('Starting concurrent active sprints was not blocked');

  // 9. Sprint Analytics
  console.log('\n--- 📊 Sprint Analytics Tests ---');
  // Mark task 1 as completed so we have interesting metrics
  // Update task 1 status to 'Completed' (last column or 'completed')
  await fetch(`${API_BASE}/workspaces/${workspaceId}/projects/${projectId}/tasks/${task1._id}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${memberToken}`,
    },
    body: JSON.stringify({
      status: 'completed',
    }),
  });
  console.log(`Task "${task1.title}" (5 Story Points) marked as completed.`);

  const analyticsRes = await fetch(`${API_BASE}/workspaces/${workspaceId}/projects/${projectId}/sprints/${sprint1Id}/analytics`, {
    headers: { 'Authorization': `Bearer ${memberToken}` },
  });
  const analyticsData = (await analyticsRes.json()) as any;
  console.log('Sprint Analytics response:', analyticsRes.status);
  console.log('Completion Rates:', JSON.stringify(analyticsData.data.completionRates, null, 2));
  console.log('Velocity metrics:', JSON.stringify(analyticsData.data.velocity, null, 2));
  console.log('Blocker tasks count:', analyticsData.data.blockers.count);
  console.log('Burndown points count:', analyticsData.data.burndown.length);

  if (!analyticsData.success) throw new Error('Analytics failed');

  // 10. Sprint Lifecycle: Complete Sprint
  console.log('\n--- 🏁 Sprint Lifecycle: Complete Sprint ---');
  // Completing sprint 1. Since task 2 is incomplete (status "To Do"), it should move to the target sprint 2.
  const completeRes = await fetch(`${API_BASE}/workspaces/${workspaceId}/projects/${projectId}/sprints/${sprint1Id}/complete`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${pmToken}`,
    },
    body: JSON.stringify({
      incompleteTasksTarget: sprint2Id,
    }),
  });
  const completeData = (await completeRes.json()) as any;
  console.log('Complete Sprint response status:', completeRes.status, 'Status:', completeData.data.status);
  if (completeData.data.status !== 'completed') throw new Error('Sprint was not completed');

  // Verify task 2 moved to Sprint 2
  const updatedTask2 = await Task.findById(task2._id);
  console.log(`Task "${task2.title}" sprint updated to: ${updatedTask2?.sprintId} (Expected: ${sprint2Id})`);
  if (updatedTask2?.sprintId?.toString() !== sprint2Id.toString()) {
    throw new Error('Incomplete task was not moved to the target sprint');
  }

  // 11. Calendar API Tests
  console.log('\n--- 📅 Workspace Calendar API Tests ---');
  // Create a meeting
  console.log('Creating a test meeting...');
  const meeting = await Meeting.create({
    title: 'Phase 6 Demo Meeting',
    agenda: 'Showcase sprint and calendar backend integrations',
    startTime: new Date(Date.now() + 1 * 24 * 60 * 60 * 1000), // tomorrow
    endTime: new Date(Date.now() + 1 * 24 * 60 * 60 * 1000 + 30 * 60 * 1000), // 30 mins later
    participants: [memberUser!._id],
    workspaceId,
    projectId,
  });
  console.log(`✅ Meeting created: "${meeting.title}"`);

  // Fetch Workspace Calendar
  console.log('Retrieving workspace calendar...');
  const calendarRes = await fetch(`${API_BASE}/workspaces/${workspaceId}/calendar`, {
    headers: { 'Authorization': `Bearer ${memberToken}` },
  });
  const calendarData = (await calendarRes.json()) as any;
  console.log('Calendar API response status:', calendarRes.status);
  console.log('Total calendar events found:', calendarData.data.events.length);
  console.log('Holidays found:', calendarData.data.holidays.length);
  console.log('Team Availability list count:', calendarData.data.teamAvailability.length);

  const availabilityMember = calendarData.data.teamAvailability.find((u: any) => u.userId === memberUser!._id.toString());
  console.log(`Member "${memberUser!.name}" busy periods count:`, availabilityMember?.busyPeriods.length);

  if (calendarData.data.events.length === 0) {
    throw new Error('No calendar events retrieved');
  }

  // 12. Google Calendar Sync Test
  console.log('\n--- ☁️ Google Calendar Sync Test ---');
  const syncRes = await fetch(`${API_BASE}/workspaces/${workspaceId}/calendar/sync-google`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${memberToken}`,
    },
  });
  const syncData = (await syncRes.json()) as any;
  console.log('Sync status:', syncRes.status);
  console.log('Sync message:', syncData.data.message);
  console.log('Simulated status:', syncData.data.simulated);
  if (!syncData.success) throw new Error('Google Calendar sync test failed');

  console.log('\n🎉 ALL PHASE 6 ENDPOINTS TESTED AND VERIFIED SUCCESSFULLY!');
  process.exit(0);
}

runTests().catch(err => {
  console.error('❌ Tests failed with error:', err);
  process.exit(1);
});
