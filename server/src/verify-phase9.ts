import mongoose from 'mongoose';
import { User } from './models/user.model';
import { Workspace } from './models/workspace.model';
import { Project } from './models/project.model';
import { Sprint } from './models/sprint.model';
import { Task } from './models/task.model';
import { Organization } from './models/organization.model';
import { WikiPage } from './models/wikiPage.model';
import { Attachment } from './models/attachment.model';
import { Message } from './models/message.model';
import { TimeLog } from './models/timeLog.model';

const MONGO_URI = 'mongodb://127.0.0.1:27017/devfusion';
const API_BASE = 'http://127.0.0.1:5000/api/v1';

async function runTests() {
  console.log('🔄 Connecting to MongoDB...');
  await mongoose.connect(MONGO_URI);
  console.log('🔌 Connected to MongoDB.');

  const ownerEmail = 'owner-phase9@devfusion.com';
  const memberEmail = 'member-phase9@devfusion.com';
  const testPassword = 'SecurePassword123!';

  // 1. Cleanup
  console.log('🧹 Cleaning up old test data...');
  if (mongoose.connection.db) {
    await mongoose.connection.db.dropCollection('workspaces').catch(() => {});
  }
  await User.deleteMany({ email: { $in: [ownerEmail, memberEmail] } });
  await Organization.deleteMany({ name: 'Phase 9 Org' });
  await Project.deleteMany({ name: 'Phase 9 Project' });
  await WikiPage.deleteMany({});
  await Attachment.deleteMany({});
  await Message.deleteMany({});
  await TimeLog.deleteMany({});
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
  const memberToken = await registerUser('Member-phase9', memberEmail);
  console.log('🔑 Tokens retrieved successfully.');

  const ownerUser = await User.findOne({ email: ownerEmail });
  const memberUser = await User.findOne({ email: memberEmail });

  // 3. Create Organization
  const org = await Organization.create({
    name: 'Phase 9 Org',
    slug: 'phase-9-org',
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
      name: 'Phase 9 Workspace',
      organizationId: org._id,
    }),
  });
  const createWsData = (await createWsRes.json()) as any;
  if (!createWsData.success) throw new Error('Workspace creation failed: ' + JSON.stringify(createWsData));
  const workspaceId = createWsData.data._id;
  console.log(`✅ Workspace created with ID: ${workspaceId}`);

  // Add Member to workspace
  await Workspace.updateOne(
    { _id: workspaceId },
    {
      $push: {
        members: [
          { userId: memberUser!._id, role: 'team_member', joinedAt: new Date() },
        ],
      },
    }
  );
  console.log('👥 Member added to Workspace.');

  // 5. Create Project
  console.log('📁 Creating project...');
  const createProjRes = await fetch(`${API_BASE}/workspaces/${workspaceId}/projects`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${ownerToken}`,
    },
    body: JSON.stringify({
      name: 'Phase 9 Project',
      description: 'Project to test Global search, dashboards, and reporting summaries',
      deadline: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString(),
      members: [memberUser!._id.toString()],
    }),
  });
  const createProjData = (await createProjRes.json()) as any;
  if (!createProjData.success) throw new Error('Project creation failed: ' + JSON.stringify(createProjData));
  const projectId = createProjData.data._id;
  console.log(`✅ Project created with ID: ${projectId}`);

  // Create subentities for search testing
  console.log('➕ Creating tasks, wiki pages, messages, and files for search...');
  
  // Task
  const taskRes = await fetch(`${API_BASE}/workspaces/${workspaceId}/projects/${projectId}/tasks`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${ownerToken}`,
    },
    body: JSON.stringify({
      title: 'Setup Phase 9 dashboard search index',
      storyPoints: 5,
      assigneeId: memberUser!._id,
      status: 'todo',
    }),
  });
  const taskData = (await taskRes.json()) as any;
  const taskId = taskData.data._id;

  // Wiki page
  await WikiPage.create({
    title: 'Phase 9 Search Guidelines',
    content: 'Details on universal regex searching.',
    projectId,
    authorId: ownerUser!._id,
  });

  // Chat message
  await Message.create({
    senderId: ownerUser!._id,
    channelId: 'general',
    workspaceId,
    content: 'We need to deploy search index soon.',
  });

  // File
  await Attachment.create({
    fileName: 'search_specs_v1.pdf',
    fileUrl: 'https://fake-s3.com/search_specs_v1.pdf',
    fileType: 'application/pdf',
    fileSize: 45000,
    projectId,
    uploaderId: ownerUser!._id,
  });

  // 6. Global Search Testing
  console.log('\n--- 🔍 Global Search API Tests ---');
  const searchRes = await fetch(`${API_BASE}/workspaces/${workspaceId}/search?q=search`, {
    headers: { 'Authorization': `Bearer ${memberToken}` },
  });
  const searchData = (await searchRes.json()) as any;
  console.log('Search status:', searchRes.status);
  console.log('Matching Projects count:', searchData.data.projects.length);
  console.log('Matching Tasks count:', searchData.data.tasks.length);
  console.log('Matching Wiki Pages count:', searchData.data.wikiPages.length);
  console.log('Matching Messages count:', searchData.data.messages.length);
  console.log('Matching Files count:', searchData.data.files.length);

  if (searchData.data.tasks.length === 0 || searchData.data.wikiPages.length === 0 || searchData.data.files.length === 0) {
    throw new Error('Global search did not return expected matches across entities');
  }

  // 7. Dashboard Summary cards
  console.log('\n--- 📊 Dashboard Summary API Tests ---');
  const summaryRes = await fetch(`${API_BASE}/workspaces/${workspaceId}/dashboard/summary`, {
    headers: { 'Authorization': `Bearer ${memberToken}` },
  });
  const summaryData = (await summaryRes.json()) as any;
  console.log('Dashboard summary status:', summaryRes.status);
  console.log('Active Projects:', summaryData.data.activeProjectsCount);
  console.log('Pending Tasks:', summaryData.data.pendingTasksCount);
  console.log('Productivity Score:', summaryData.data.productivityScore);
  console.log('Upcoming Deadlines count:', summaryData.data.upcomingDeadlines.length);

  if (summaryData.data.activeProjectsCount !== 1 || summaryData.data.pendingTasksCount !== 1) {
    throw new Error('Dashboard summary calculation values mismatch');
  }

  // 8. Dashboard Analytics & Health Scores
  console.log('\n--- 📈 Dashboard Analytics API Tests ---');
  const analyticsRes = await fetch(`${API_BASE}/workspaces/${workspaceId}/dashboard/analytics`, {
    headers: { 'Authorization': `Bearer ${ownerToken}` },
  });
  const analyticsData = (await analyticsRes.json()) as any;
  console.log('Dashboard analytics status:', analyticsRes.status);
  console.log('Workload Distribution entries:', analyticsData.data.workloadDistribution.length);
  console.log('Project Health Scores count:', analyticsData.data.projectHealthScores.length);
  console.log('Project Health Score details:', JSON.stringify(analyticsData.data.projectHealthScores[0], null, 2));

  if (analyticsData.data.projectHealthScores[0].healthScore === undefined) {
    throw new Error('Project health score calculation was not returned');
  }

  // 9. Project Summary Report (JSON format)
  console.log('\n--- 📄 Project Reporting: JSON Summary ---');
  const reportJsonRes = await fetch(`${API_BASE}/workspaces/${workspaceId}/projects/${projectId}/reports/summary`, {
    headers: { 'Authorization': `Bearer ${ownerToken}` },
  });
  const reportJsonData = (await reportJsonRes.json()) as any;
  console.log('Report JSON status:', reportJsonRes.status);
  console.log('Report Project Name:', reportJsonData.data.project.name);
  console.log('Report Health Score:', reportJsonData.data.project.healthScore);
  console.log('Report Contributions Count:', reportJsonData.data.memberContributions.length);

  // 10. Project Summary Report (CSV format export)
  console.log('\n--- 📥 Project Reporting: CSV Export ---');
  const reportCsvRes = await fetch(`${API_BASE}/workspaces/${workspaceId}/projects/${projectId}/reports/summary?format=csv`, {
    headers: { 'Authorization': `Bearer ${ownerToken}` },
  });
  const reportCsvText = await reportCsvRes.text();
  console.log('Report CSV status:', reportCsvRes.status);
  console.log('Content-Type Header:', reportCsvRes.headers.get('content-type'));
  console.log('Content-Disposition Header:', reportCsvRes.headers.get('content-disposition'));
  console.log('CSV First 150 chars of output:\n', reportCsvText.substring(0, 150));

  if (!reportCsvRes.headers.get('content-type')?.includes('text/csv')) {
    throw new Error('Report CSV export did not return text/csv content-type');
  }
  if (!reportCsvText.includes('PROJECT SUMMARY REPORT') || !reportCsvText.includes('TEAM MEMBER CONTRIBUTIONS')) {
    throw new Error('CSV report format structure is missing key sections');
  }

  console.log('\n🎉 ALL PHASE 9 ENDPOINTS TESTED AND VERIFIED SUCCESSFULLY!');
  process.exit(0);
}

runTests().catch(err => {
  console.error('❌ Tests failed with error:', err);
  process.exit(1);
});
