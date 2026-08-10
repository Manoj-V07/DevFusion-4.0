import request from 'supertest';
import mongoose from 'mongoose';
import app from '../app';
import { User } from '../models/user.model';
import { Workspace } from '../models/workspace.model';
import { Organization } from '../models/organization.model';
import { Project } from '../models/project.model';

const TEST_MONGO_URI = 'mongodb://127.0.0.1:27017/devfusion-jest-tests';

beforeAll(async () => {
  // Disconnect from standard dev db if connected, and connect to test db
  await mongoose.disconnect();
  await mongoose.connect(TEST_MONGO_URI);
});

afterAll(async () => {
  // Cleanup test database collections and close connection
  if (mongoose.connection.db) {
    await mongoose.connection.db.dropDatabase();
  }
  await mongoose.disconnect();
});

describe('🟢 Integration Test Suite: DevFusion V4 APIs', () => {
  let accessToken: string;
  let workspaceId: string;
  const testEmail = 'jest-test@devfusion.com';
  const testPassword = 'Password123!';

  // 1. Health Check
  describe('GET /health', () => {
    it('should return 200 and healthy status message', async () => {
      const res = await request(app).get('/api/v1/health');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toContain('healthy');
    });
  });

  // 2. Authentications & Registers
  describe('POST /auth/register and /auth/login', () => {
    it('should register a new user successfully', async () => {
      const res = await request(app)
        .post('/api/v1/auth/register')
        .send({
          name: 'Jest Tester',
          email: testEmail,
          password: testPassword,
        });

      expect(res.status).toBe(211);
      expect(res.body.success).toBe(true);

      // Verify email manually in DB to allow login
      await User.updateOne({ email: testEmail }, { $set: { emailVerified: true } });
    });

    it('should login the tester and return JWT access token', async () => {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({
          email: testEmail,
          password: testPassword,
        });

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveProperty('accessToken');
      accessToken = res.body.data.accessToken;
    });
  });

  // 3. Security: Role Authorization & Protection
  describe('Route Guards & RBAC Checks', () => {
    it('should refuse access to workspaces list without auth token (401)', async () => {
      const res = await request(app).get('/api/v1/workspaces');
      expect(res.status).toBe(401);
    });

    it('should refuse access to platform admin route for non-admin user (403)', async () => {
      const res = await request(app)
        .get('/api/v1/admin/users')
        .set('Authorization', `Bearer ${accessToken}`);
      
      expect(res.status).toBe(403);
    });
  });

  // 4. Workspace Creation
  describe('POST /workspaces', () => {
    it('should create a workspace successfully for authenticated user', async () => {
      // Create helper org first
      const testerUser = await User.findOne({ email: testEmail });
      const org = await Organization.create({
        name: 'Jest Org',
        slug: 'jest-org',
        ownerId: testerUser!._id,
      });

      const res = await request(app)
        .post('/api/v1/workspaces')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          name: 'Jest Workspace',
          organizationId: org._id,
        });

      expect(res.status).toBe(201);
      expect(res.body.data).toHaveProperty('_id');
      workspaceId = res.body.data._id;
    });
  });

  // 5. Input Sanitization (XSS and script blocks protection)
  describe('Input Sanitization middleware checks', () => {
    it('should strip XSS script blocks and HTML tags from project name', async () => {
      const res = await request(app)
        .post(`/api/v1/workspaces/${workspaceId}/projects`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          name: "Project <script>alert('xss')</script>Sanitized Name",
          description: "Clean desc containing no tags",
          members: [],
        });

      expect(res.status).toBe(201);
      
      // Fetch saved project directly from DB to verify it was sanitized
      const savedProject = await Project.findById(res.body.data._id);
      expect(savedProject?.name).toBe('Project Sanitized Name');
    });
  });
});
