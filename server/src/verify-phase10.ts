import mongoose from 'mongoose';
import { User } from './models/user.model';
import { Workspace } from './models/workspace.model';
import { Project } from './models/project.model';
import { Organization } from './models/organization.model';
import { Task } from './models/task.model';
import { WikiPage } from './models/wikiPage.model';
import { Integration } from './models/integration.model';
import { ActivityLog } from './models/activityLog.model';

const MONGO_URI = 'mongodb://127.0.0.1:27017/devfusion';
const API_BASE = 'http://127.0.0.1:5000/api/v1';

async function runTests() {
  console.log('🔄 Connecting to MongoDB...');
  await mongoose.connect(MONGO_URI);
  console.log('🔌 Connected to MongoDB.');

  const ownerEmail = 'owner-phase10@devfusion.com';
  const memberEmail = 'member-phase10@devfusion.com';
  const adminEmail = 'admin-phase10@devfusion.com';
  const testPassword = 'SecurePassword123!';

  // 1. Cleanup
  console.log('🧹 Cleaning up old test data...');
  if (mongoose.connection.db) {
    await mongoose.connection.db.dropCollection('workspaces').catch(() => {});
  }
  await User.deleteMany({ email: { $in: [ownerEmail, memberEmail, adminEmail] } });
  await Organization.deleteMany({ name: 'Phase 10 Org' });
  await Project.deleteMany({ name: 'Phase 10 Project' });
  await Task.deleteMany({});
  await WikiPage.deleteMany({});
  await Integration.deleteMany({});
  console.log('🧹 Cleanup complete.');

  // 2. Register & Verify Users
  const registerUser = async (name: string, email: string, role: string = 'team_member') => {
    const regRes = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password: testPassword }),
    });
    const regData = (await regRes.json()) as any;
    if (!regData.success) throw new Error(`Registration failed for ${email}`);
    
    // Auto verify email in DB and set custom role
    await User.updateOne({ email }, { $set: { emailVerified: true, role } });
    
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
  const memberToken = await registerUser('Member-phase10', memberEmail);
  const adminToken = await registerUser('Platform Admin', adminEmail, 'admin');
  console.log('🔑 Tokens retrieved successfully.');

  const ownerUser = await User.findOne({ email: ownerEmail });
  const memberUser = await User.findOne({ email: memberEmail });

  // 3. Create Organization
  const org = await Organization.create({
    name: 'Phase 10 Org',
    slug: 'phase-10-org',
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
      name: 'Phase 10 Workspace',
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
      name: 'Phase 10 Project',
      description: 'Project for integrations and AI tests',
      deadline: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString(),
      members: [memberUser!._id.toString()],
    }),
  });
  const createProjData = (await createProjRes.json()) as any;
  if (!createProjData.success) throw new Error('Project creation failed: ' + JSON.stringify(createProjData));
  const projectId = createProjData.data._id;
  console.log(`✅ Project created with ID: ${projectId}`);

  // 6. GitHub Webhook Integration Testing
  console.log('\n--- ⚙️ GitHub Integration Webhook Tests ---');
  // Create integration config record
  const integration = await Integration.create({
    name: 'github',
    workspaceId,
    isActive: true,
    config: {
      repositoryName: 'Manoj-V07/DevFusion-4.0',
      defaultProjectId: projectId,
    },
  });
  console.log(`GitHub Integration record seeded for repository मनोज/DevFusion-4.0`);

  // Create a task
  const taskRes = await fetch(`${API_BASE}/workspaces/${workspaceId}/projects/${projectId}/tasks`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${ownerToken}`,
    },
    body: JSON.stringify({
      title: 'Fix auth security holes',
      storyPoints: 5,
      assigneeId: memberUser!._id,
      status: 'todo',
    }),
  });
  const taskData = (await taskRes.json()) as any;
  const taskId = taskData.data._id;
  console.log(`Seeded Task "${taskData.data.title}" with ID: ${taskId}`);

  // Trigger commit webhook resolving this taskId
  console.log('Triggering GitHub commit webhook payload...');
  const webhookRes = await fetch(`${API_BASE}/integrations/github/webhook`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Github-Event': 'push',
    },
    body: JSON.stringify({
      commits: [
        {
          id: '1a2b3c4d5e',
          message: `Fix auth bugs. closes #${taskId}`,
          author: { name: 'ManV' },
        },
      ],
    }),
  });
  const webhookData = (await webhookRes.json()) as any;
  console.log('Webhook response status:', webhookRes.status, 'Processed:', webhookData.data.processed);

  // Check if task status automatically updated to 'completed'
  const updatedTask = await Task.findById(taskId);
  console.log('Updated Task Status:', updatedTask?.status);
  if (updatedTask?.status !== 'completed') {
    throw new Error('Task was not closed/completed by the commit resolve webhook');
  }
  console.log('✅ Task successfully resolved via GitHub Webhook!');

  // 7. AI Risk Predictor Testing
  console.log('\n--- 🧠 AI Risk Predictor Tests ---');
  // Create an overdue task to trigger risk prediction values
  await Task.create({
    title: 'Outdated task',
    projectId,
    reporterId: ownerUser!._id,
    dueDate: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000), // 5 days overdue
    priority: 'urgent',
    status: 'todo',
  });

  const aiRiskRes = await fetch(`${API_BASE}/workspaces/${workspaceId}/ai/projects/${projectId}/risk`, {
    headers: { 'Authorization': `Bearer ${memberToken}` },
  });
  const aiRiskData = (await aiRiskRes.json()) as any;
  console.log('AI Risk Predictor Status:', aiRiskRes.status);
  console.log('Risk Level:', aiRiskData.data.riskLevel);
  console.log('Risk Score:', aiRiskData.data.riskScore);
  console.log('Recommendations count:', aiRiskData.data.recommendations.length);
  if (aiRiskData.data.riskLevel === 'low') {
    throw new Error('Overdue tasks were not reflected in project risk calculations');
  }

  // 8. AI Workspace Chatbot Testing
  console.log('\n--- 💬 AI Workspace Chatbot Tests ---');
  // Create matching wiki page
  await WikiPage.create({
    title: 'Platform deployment instructions',
    content: 'Ensure Docker compose is built.',
    projectId,
    authorId: ownerUser!._id,
  });

  const chatbotRes = await fetch(`${API_BASE}/workspaces/${workspaceId}/ai/chatbot`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${memberToken}`,
    },
    body: JSON.stringify({
      query: 'deployment instructions',
    }),
  });
  const chatbotData = (await chatbotRes.json()) as any;
  console.log('Chatbot response status:', chatbotRes.status);
  console.log('Chatbot response answer:\n', chatbotData.data.answer);
  console.log('Chatbot citations count:', chatbotData.data.citations.length);
  if (chatbotData.data.citations.length === 0) {
    throw new Error('AI chatbot did not reference the matching workspace wiki page');
  }

  // 9. Platform Admin Dashboard APIs Testing
  console.log('\n--- 🛡️ Platform Admin Dashboard Tests ---');
  
  // List Users
  const adminUsersRes = await fetch(`${API_BASE}/admin/users`, {
    headers: { 'Authorization': `Bearer ${adminToken}` },
  });
  const adminUsersData = (await adminUsersRes.json()) as any;
  console.log('Admin list users status:', adminUsersRes.status, 'Total users in system:', adminUsersData.data.total);

  // View Audit Logs
  const auditLogsRes = await fetch(`${API_BASE}/admin/audit-logs`, {
    headers: { 'Authorization': `Bearer ${adminToken}` },
  });
  const auditLogsData = (await auditLogsRes.json()) as any;
  console.log('Admin list audit logs status:', auditLogsRes.status, 'Logs listed count:', auditLogsData.data.length);
  if (auditLogsData.data.length === 0) {
    throw new Error('Admin audit logs listing failed');
  }

  // Toggle user suspension
  console.log(`Suspending member account ${memberUser!._id}...`);
  const suspendRes = await fetch(`${API_BASE}/admin/users/${memberUser!._id}/status`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ status: 'suspended' }),
  });
  const suspendData = (await suspendRes.json()) as any;
  console.log('Suspend status code:', suspendRes.status, 'User status:', suspendData.data.status);
  if (suspendData.data.status !== 'suspended') {
    throw new Error('Admin suspension update failed');
  }

  // 10. Role Protection Validation
  console.log('\n--- 🔒 Role Protection Checks ---');
  // Suspended user should be blocked from using platform
  const memberWorkspaceRes = await fetch(`${API_BASE}/workspaces`, {
    headers: { 'Authorization': `Bearer ${memberToken}` },
  });
  console.log('Suspended Member workspaces query code:', memberWorkspaceRes.status, '(Expected: 403)');
  if (memberWorkspaceRes.status !== 403) {
    throw new Error('Suspended user was not blocked from endpoints');
  }

  // Workspace Owner (non-admin) trying to request admin settings (should return 403)
  const ownerAdminRes = await fetch(`${API_BASE}/admin/settings`, {
    headers: { 'Authorization': `Bearer ${ownerToken}` },
  });
  console.log('Workspace Owner admin request code:', ownerAdminRes.status, '(Expected: 403)');
  if (ownerAdminRes.status !== 403) {
    throw new Error('Admin check bypass: non-admin accessed admin API');
  }

  console.log('\n🎉 ALL PHASE 10 ENDPOINTS TESTED AND VERIFIED SUCCESSFULLY!');
  process.exit(0);
}

runTests().catch(err => {
  console.error('❌ Tests failed with error:', err);
  process.exit(1);
});
