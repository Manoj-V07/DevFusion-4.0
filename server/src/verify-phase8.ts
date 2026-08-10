import mongoose from 'mongoose';
import { io as ClientSocket } from 'socket.io-client';
import { User } from './models/user.model';
import { Workspace } from './models/workspace.model';
import { Project } from './models/project.model';
import { Organization } from './models/organization.model';
import { Message } from './models/message.model';
import { Notification } from './models/notification.model';

const MONGO_URI = 'mongodb://127.0.0.1:27017/devfusion';
const API_BASE = 'http://127.0.0.1:5000/api/v1';
const WS_BASE = 'http://127.0.0.1:5000';

async function runTests() {
  console.log('🔄 Connecting to MongoDB...');
  await mongoose.connect(MONGO_URI);
  console.log('🔌 Connected to MongoDB.');

  const ownerEmail = 'owner-phase8@devfusion.com';
  const memberEmail = 'member-phase8@devfusion.com';
  const testPassword = 'SecurePassword123!';

  // 1. Cleanup
  console.log('🧹 Cleaning up old test data...');
  if (mongoose.connection.db) {
    await mongoose.connection.db.dropCollection('workspaces').catch(() => {});
  }
  await User.deleteMany({ email: { $in: [ownerEmail, memberEmail] } });
  await Organization.deleteMany({ name: 'Phase 8 Org' });
  await Project.deleteMany({ name: 'Phase 8 Test Project' });
  await Message.deleteMany({});
  await Notification.deleteMany({});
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
  const memberToken = await registerUser('Member-phase8', memberEmail);
  console.log('🔑 Tokens retrieved successfully.');

  const ownerUser = await User.findOne({ email: ownerEmail });
  const memberUser = await User.findOne({ email: memberEmail });

  // 3. Create Organization
  const org = await Organization.create({
    name: 'Phase 8 Org',
    slug: 'phase-8-org',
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
      name: 'Phase 8 Workspace',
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

  // 5. Connect Socket.IO Clients
  console.log('\n--- 🔌 Socket.IO Client Connections ---');
  
  const connectSocket = (token: string): Promise<any> => {
    return new Promise((resolve, reject) => {
      const socket = ClientSocket(WS_BASE, {
        query: { token },
        transports: ['websocket'],
      });
      socket.on('connect', () => resolve(socket));
      socket.on('connect_error', (err) => reject(err));
    });
  };

  const ownerSocket = await connectSocket(ownerToken);
  const memberSocket = await connectSocket(memberToken);
  console.log('✅ Both Socket.IO clients connected successfully.');

  // 6. Test Channel Join & Chat Message
  console.log('\n--- 💬 Real-Time Channel Chat Tests ---');
  const testChannelId = 'general-chat-channel';

  // Join channel room
  ownerSocket.emit('join_channel', { channelId: testChannelId });
  memberSocket.emit('join_channel', { channelId: testChannelId });

  // Send message and listen for event
  const messagePromise = new Promise<any>((resolve) => {
    memberSocket.on('new_message', (msg: any) => {
      resolve(msg);
    });
  });

  console.log('Emitting "send_message" from Owner...');
  ownerSocket.emit('send_message', {
    channelId: testChannelId,
    workspaceId,
    content: 'Hello Team! Welcome to Phase 8 workspace chat.',
  });

  const receivedMsg = await messagePromise;
  console.log(`✅ Message received by Member in real-time: "${receivedMsg.content}"`);
  console.log(`Sender: ${receivedMsg.senderId.name}`);

  // Check MongoDB persistence
  const dbMsg = await Message.findById(receivedMsg._id);
  console.log('MongoDB Saved Message Content:', dbMsg?.content);
  if (!dbMsg) throw new Error('Chat message was not persisted in MongoDB');

  // 7. Thread replies
  console.log('\n--- 🧵 Thread Replies Tests ---');
  const threadPromise = new Promise<any>((resolve) => {
    ownerSocket.on('thread_updated', (data: any) => {
      resolve(data);
    });
  });

  console.log('Emitting "add_thread_message" from Member...');
  memberSocket.emit('add_thread_message', {
    messageId: receivedMsg._id,
    content: 'Replying to owner: sounds exciting!',
  });

  const threadUpdate = await threadPromise;
  console.log('✅ Thread replies count updated:', threadUpdate.threadedMessages.length);
  console.log('Reply content:', threadUpdate.threadedMessages[0].content);
  if (threadUpdate.threadedMessages.length !== 1) throw new Error('Thread reply failed');

  // 8. Reactions
  console.log('\n--- 👍 Emoji Reactions Tests ---');
  const reactionPromise = new Promise<any>((resolve) => {
    memberSocket.on('reaction_updated', (data: any) => {
      resolve(data);
    });
  });

  console.log('Emitting "add_reaction" from Owner...');
  ownerSocket.emit('add_reaction', {
    messageId: receivedMsg._id,
    emoji: '🔥',
  });

  const reactionUpdate = await reactionPromise;
  console.log('✅ Emoji Reaction updated:', reactionUpdate.reactions[0].emoji, 'Users count:', reactionUpdate.reactions[0].users.length);
  if (reactionUpdate.reactions.length !== 1) throw new Error('Emoji reaction failed');

  // 9. Mentions & Real-Time Socket Alerts
  console.log('\n--- 🔔 Chat Mentions & Real-time Alerts ---');
  const notifPromise = new Promise<any>((resolve) => {
    memberSocket.on('new_notification', (notif: any) => {
      resolve(notif);
    });
  });

  console.log('Owner sending a chat message mentioning @Member-phase8...');
  ownerSocket.emit('send_message', {
    channelId: testChannelId,
    workspaceId,
    content: 'Hey @Member-phase8, could you take a look at the logs?',
  });

  const receivedNotif = await notifPromise;
  console.log('✅ Member received real-time socket alert:');
  console.log('Title:', receivedNotif.title);
  console.log('Message:', receivedNotif.message);
  console.log('Type:', receivedNotif.type);
  if (receivedNotif.type !== 'mention') throw new Error('Mention real-time notification alert failed');

  // 10. REST Inbox APIs
  console.log('\n--- 📬 REST Notification Inbox Tests ---');
  
  // List Notifications
  const getNotifs = await fetch(`${API_BASE}/workspaces/${workspaceId}/notifications`, {
    headers: { 'Authorization': `Bearer ${memberToken}` },
  });
  const getNotifsData = (await getNotifs.json()) as any;
  console.log('List notifications status:', getNotifs.status, 'Notifications count:', getNotifsData.data.length);
  if (getNotifsData.data.length === 0) throw new Error('Listing notifications failed');
  const notifId = getNotifsData.data[0]._id;

  // Mark notification as read
  console.log(`Marking notification ${notifId} as read...`);
  const readRes = await fetch(`${API_BASE}/workspaces/${workspaceId}/notifications/${notifId}/read`, {
    method: 'PUT',
    headers: { 'Authorization': `Bearer ${memberToken}` },
  });
  const readData = (await readRes.json()) as any;
  console.log('Mark read status:', readRes.status, 'IsRead:', readData.data.isRead);
  if (readData.data.isRead !== true) throw new Error('Marking notification as read failed');

  // Mark all notifications as read
  console.log('Marking all notifications as read...');
  const readAllRes = await fetch(`${API_BASE}/workspaces/${workspaceId}/notifications/read-all`, {
    method: 'PUT',
    headers: { 'Authorization': `Bearer ${memberToken}` },
  });
  console.log('Mark all read status:', readAllRes.status);

  // Close connections
  ownerSocket.disconnect();
  memberSocket.disconnect();

  console.log('\n🎉 ALL PHASE 8 REAL-TIME CHAT & NOTIFICATIONS TESTED AND VERIFIED SUCCESSFULLY!');
  process.exit(0);
}

runTests().catch(err => {
  console.error('❌ Tests failed with error:', err);
  process.exit(1);
});
