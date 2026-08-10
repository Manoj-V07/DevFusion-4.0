import mongoose from 'mongoose';
import { User } from './models/user.model';
import { generate } from 'otplib';

const MONGO_URI = 'mongodb://localhost:27017/devfusion';
const API_BASE = 'http://localhost:5000/api/v1';

async function runTests() {
  console.log('🔄 Connecting to MongoDB...');
  await mongoose.connect(MONGO_URI);
  console.log('🔌 Connected to MongoDB.');

  const testEmail = 'test-auth@devfusion.com';
  const testPassword = 'SecurePassword123!';

  // 1. Cleanup old test user
  await User.deleteMany({ email: testEmail });
  console.log(`🧹 Cleaned up old test users with email ${testEmail}`);

  // 2. Register new user
  console.log('\n📝 1. Testing Registration...');
  const regRes = await fetch(`${API_BASE}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Test Auth User',
      email: testEmail,
      password: testPassword,
    }),
  });

  const regData = (await regRes.json()) as any;
  console.log(`Registration Response Status: ${regRes.status}`);
  console.log('Registration Response Body:', JSON.stringify(regData, null, 2));

  if (!regData.success) {
    throw new Error('Registration failed');
  }

  // 3. Test Workspace Creation BLOCK for unverified email
  console.log('\n🔒 2. Testing Workspace Creation block before email verification...');
  // We need to login first to get the access token of this unverified user
  const loginUnverifiedRes = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: testEmail, password: testPassword }),
  });
  const loginUnverifiedData = (await loginUnverifiedRes.json()) as any;
  const unverifiedAccessToken = loginUnverifiedData.data.accessToken;

  // Try creating a workspace with unverified email token
  const createWsRes = await fetch(`${API_BASE}/workspaces`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${unverifiedAccessToken}`
    },
    body: JSON.stringify({ name: 'Prohibited Workspace' }),
  });
  const createWsData = (await createWsRes.json()) as any;
  console.log(`Workspace Creation response code: ${createWsRes.status} (Expected: 403)`);
  console.log('Workspace Creation body:', JSON.stringify(createWsData, null, 2));

  if (createWsRes.status !== 403) {
    throw new Error('Email verification check failed: Workspace was created for unverified user');
  }
  console.log('✅ Workspace creation correctly blocked for unverified email!');

  // 4. Find verification token from DB
  const userInDb = await User.findOne({ email: testEmail });
  if (!userInDb || !userInDb.verificationToken) {
    throw new Error('Verification token not found in database');
  }
  console.log(`\n🔍 Found verification token in DB: ${userInDb.verificationToken}`);

  // 5. Verify email address
  console.log('\n📧 3. Testing Email Verification...');
  const verifyRes = await fetch(`${API_BASE}/auth/verify-email?token=${userInDb.verificationToken}`);
  const verifyData = (await verifyRes.json()) as any;
  console.log(`Email verification Response Status: ${verifyRes.status}`);
  console.log('Email verification Body:', JSON.stringify(verifyData, null, 2));

  if (!verifyData.success) {
    throw new Error('Email verification failed');
  }

  // 6. Test Workspace Creation ALLOWED after verification
  console.log('\n🔓 4. Testing Workspace Creation after email verification...');
  // Get new access token (emailVerified state is updated on User DB, so we get updated state at login or request)
  const loginVerifiedRes = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: testEmail, password: testPassword }),
  });
  const loginVerifiedData = (await loginVerifiedRes.json()) as any;
  const verifiedAccessToken = loginVerifiedData.data.accessToken;

  const createWsOkRes = await fetch(`${API_BASE}/workspaces`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${verifiedAccessToken}`
    },
    body: JSON.stringify({ name: 'Permitted Workspace' }),
  });
  const createWsOkData = (await createWsOkRes.json()) as any;
  console.log(`Workspace Creation status code: ${createWsOkRes.status} (Expected: 200)`);
  console.log('Workspace Creation body:', JSON.stringify(createWsOkData, null, 2));

  if (createWsOkRes.status !== 200) {
    throw new Error('Workspace creation failed after verification');
  }
  console.log('✅ Workspace creation allowed successfully after email verification!');

  // 7. Test 2FA Setup
  console.log('\n🔑 5. Testing 2FA Setup (TOTP)...');
  const setup2faRes = await fetch(`${API_BASE}/auth/2fa/setup`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${verifiedAccessToken}`
    }
  });
  const setup2faData = (await setup2faRes.json()) as any;
  console.log(`2FA Setup response code: ${setup2faRes.status}`);
  console.log('2FA Setup body:', JSON.stringify(setup2faData, null, 2));

  if (!setup2faData.success) {
    throw new Error('2FA setup failed');
  }

  const twoFactorSecret = setup2faData.data.secret;
  console.log(`🔍 2FA Temp Secret: ${twoFactorSecret}`);

  // 8. Verify and Activate 2FA
  console.log('\n🔑 6. Testing 2FA activation code verification...');
  // Generate TOTP token using the secret
  const otpCode = await generate({ secret: twoFactorSecret });
  console.log(`Generated OTP code: ${otpCode}`);

  const verify2faRes = await fetch(`${API_BASE}/auth/2fa/verify`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${verifiedAccessToken}`
    },
    body: JSON.stringify({ code: otpCode }),
  });
  const verify2faData = (await verify2faRes.json()) as any;
  console.log(`2FA verification response code: ${verify2faRes.status}`);
  console.log('2FA verification body:', JSON.stringify(verify2faData, null, 2));

  if (!verify2faData.success) {
    throw new Error('2FA activation verification failed');
  }
  console.log('✅ 2FA successfully activated on account!');

  // 9. Login with 2FA requirement
  console.log('\n🔑 7. Testing Login requiring 2FA...');
  const login2faRes = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: testEmail, password: testPassword }),
  });
  const login2faData = (await login2faRes.json()) as any;
  console.log(`Login response code: ${login2faRes.status}`);
  console.log('Login body:', JSON.stringify(login2faData, null, 2));

  if (!login2faData.data.twoFactorRequired) {
    throw new Error('2FA challenge was not prompted during login');
  }
  console.log('✅ 2FA challenge correctly prompted!');

  const tempToken = login2faData.data.tempToken;

  // 10. Login with 2FA Code verification
  console.log('\n🔑 8. Testing verification of 2FA code during login...');
  const loginOtpCode = await generate({ secret: twoFactorSecret });
  const loginVerifyRes = await fetch(`${API_BASE}/auth/2fa/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tempToken, code: loginOtpCode }),
  });
  const loginVerifyData = (await loginVerifyRes.json()) as any;
  console.log(`2FA Login response code: ${loginVerifyRes.status}`);
  console.log('2FA Login body:', JSON.stringify(loginVerifyData, null, 2));

  if (!loginVerifyData.success || !loginVerifyData.data.accessToken) {
    throw new Error('2FA login verification failed');
  }
  console.log('✅ Login completed successfully with 2FA code verification!');

  // 11. Cleanup test user
  await User.deleteMany({ email: testEmail });
  console.log('\n🧹 Cleaned up test user.');
  
  await mongoose.disconnect();
  console.log('🔌 Disconnected from MongoDB.');
  console.log('\n🎉 ALL TESTS COMPLETED SUCCESSFULLY!');
}

runTests().catch((err) => {
  console.error('\n❌ TEST FAILED:', err);
  mongoose.disconnect();
  process.exit(1);
});
