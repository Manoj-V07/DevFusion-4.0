# DevFusion API Documentation

This document details the APIs deployed in the DevFusion platform.

---

## Phase 1 — System & Documentation APIs

### 1. System Health Check API
Retrieves operational status metrics of the Express backend and the connected MongoDB database instance.
* **URL:** `/api/v1/health`
* **Method:** `GET`
* **Headers Required:** None
* **Authentication:** None (Public)

#### Sample Response (200 OK)
```json
{
  "success": true,
  "message": "System is healthy",
  "data": {
    "status": "UP",
    "uptime": 122.7188,
    "nodeVersion": "v22.13.1",
    "env": "development",
    "memoryUsage": {
      "rss": "70.71 MB",
      "heapTotal": "26.13 MB",
      "heapUsed": "24.21 MB"
    },
    "database": {
      "status": "connected",
      "isConnected": true
    }
  }
}
```

### 2. Swagger API Documentation
Serves the interactive OpenAPI 3.0 UI interface.
* **URL:** `/api-docs` (Redirects to `/api-docs/`)
* **Method:** `GET`
* **Authentication:** None (Public)

---

## Phase 2 — Authentication, Sessions & User Accounts APIs

All Authentication endpoints are prefixed with `/api/v1/auth`.

### 1. Register User
Registers a new user, hashes the password, and dispatches a verification token email.
* **URL:** `/api/v1/auth/register`
* **Method:** `POST`
* **Body Parameters:**
  - `name` (string, required)
  - `email` (string, required)
  - `password` (string, required)

#### Sample Request Body
```json
{
  "name": "Alex Dev",
  "email": "alex@devfusion.com",
  "password": "SecurePassword123!"
}
```

#### Sample Response (211 Created)
```json
{
  "success": true,
  "message": "Registration successful. Please verify your email.",
  "data": {
    "id": "67a95edba672657a8e0ca5af",
    "email": "alex@devfusion.com",
    "name": "Alex Dev"
  }
}
```

---

### 2. Verify Email
Verifies a registered email address using the token received in the verification email.
* **URL:** `/api/v1/auth/verify-email`
* **Method:** `GET`
* **Query Parameters:**
  - `token` (string, required)

#### Sample Request
```http
GET /api/v1/auth/verify-email?token=679d91dec68bbee3d806fc0d283a8576b77fdc411f8ad5da03fd1238ad375dbc
```

#### Sample Response (200 OK)
```json
{
  "success": true,
  "message": "Email successfully verified. You can now log in.",
  "data": null
}
```

---

### 3. User Login
Authenticates credentials and returns a short-lived access token. Sets a long-lived refresh token in a secure `httpOnly` cookie.
* **URL:** `/api/v1/auth/login`
* **Method:** `POST`
* **Body Parameters:**
  - `email` (string, required)
  - `password` (string, required)

#### Sample Request Body
```json
{
  "email": "alex@devfusion.com",
  "password": "SecurePassword123!"
}
```

#### Sample Response (200 OK — Standard Success)
```json
{
  "success": true,
  "message": "Logged in successfully",
  "data": {
    "accessToken": "eyJhbGciOiJIUzI1NiIsIn...",
    "user": {
      "id": "67a95edba672657a8e0ca5af",
      "email": "alex@devfusion.com",
      "name": "Alex Dev",
      "role": "team_member",
      "emailVerified": true
    }
  }
}
```

#### Sample Response (200 OK — Two-Factor Challenge Required)
If 2FA is active, a short-lived temporary token is returned to pass to the 2FA login verification endpoint.
```json
{
  "success": true,
  "message": "Two-factor authentication code required.",
  "data": {
    "twoFactorRequired": true,
    "tempToken": "eyJhbGciOiJIUzI1NiIsInR5c..."
  }
}
```

---

### 4. Google OAuth Login
Authenticates using a Google OAuth Identity Token. Creates a new email-verified user if they do not exist.
* **URL:** `/api/v1/auth/google`
* **Method:** `POST`
* **Body Parameters:**
  - `idToken` (string, required)

#### Sample Request Body
```json
{
  "idToken": "eyJhbGciOiJSUzI1NiIs..."
}
```

#### Sample Response (200 OK)
Returns access token and logs user in, matching the Standard Login schema.

---

### 5. Refresh Token (Token Rotation)
Validates the refresh token secure cookie, invalidates it, generates a new pair of access and refresh tokens, and registers the new session (Refresh Token Rotation).
* **URL:** `/api/v1/auth/refresh`
* **Method:** `POST`
* **Headers Required:** Sends `Cookie: refreshToken=<token>`
* **Cookie Params:** `httpOnly: true`, `secure`, `sameSite: strict`

#### Sample Response (200 OK)
```json
{
  "success": true,
  "message": "Token refreshed successfully",
  "data": {
    "accessToken": "eyJhbGciOiJIUzI1NiIsIn..."
  }
}
```

---

### 6. Forgot Password (Request OTP)
Sends a 6-digit password reset OTP to the user's email.
* **URL:** `/api/v1/auth/forgot-password`
* **Method:** `POST`
* **Body Parameters:**
  - `email` (string, required)

#### Sample Request Body
```json
{
  "email": "alex@devfusion.com"
}
```

#### Sample Response (200 OK)
```json
{
  "success": true,
  "message": "Password reset OTP has been sent to your email.",
  "data": null
}
```
*(Note: In local `development` environment only, the JSON response returns the generated `otp` code under data for easy endpoint testing: `{"success": true, "message": "...", "data": {"otp": "123456"}}`)*

---

### 7. Reset Password (Submit OTP)
Resets the account password and invalidates all active device sessions.
* **URL:** `/api/v1/auth/reset-password`
* **Method:** `POST`
* **Body Parameters:**
  - `email` (string, required)
  - `otp` (string, 6-digit code, required)
  - `newPassword` (string, required)

#### Sample Request Body
```json
{
  "email": "alex@devfusion.com",
  "otp": "123456",
  "newPassword": "NewSecurePassword456!"
}
```

#### Sample Response (200 OK)
```json
{
  "success": true,
  "message": "Password reset successful. Please log in with your new password.",
  "data": null
}
```

---

### 8. User Logout
Invalidates the current session's refresh token and clears cookies.
* **URL:** `/api/v1/auth/logout`
* **Method:** `POST`
* **Headers Required:** Sends `Cookie: refreshToken=<token>`

#### Sample Response (200 OK)
```json
{
  "success": true,
  "message": "Logged out successfully",
  "data": null
}
```

---

### 9. Logout From All Devices
Invalidates all sessions across all devices for the authenticated user and clears cookies.
* **URL:** `/api/v1/auth/logout-all`
* **Method:** `POST`
* **Headers Required:** `Authorization: Bearer <accessToken>` or sends `Cookie: refreshToken=<token>`

#### Sample Response (200 OK)
```json
{
  "success": true,
  "message": "Logged out from all devices successfully",
  "data": null
}
```

---

### 10. Setup Two-Factor Authentication (2FA)
Generates a TOTP authenticator secret and QR code URL for setting up Google Authenticator.
* **URL:** `/api/v1/auth/2fa/setup`
* **Method:** `POST`
* **Headers Required:** `Authorization: Bearer <accessToken>`

#### Sample Response (200 OK)
```json
{
  "success": true,
  "message": "Scan the QR code and verify to complete 2FA activation",
  "data": {
    "secret": "7PEBOQSNS7XWWQFKDZYLN7UWPECSTN4R",
    "qrCodeUrl": "data:image/png;base64,iVBORw0KGgo..."
  }
}
```

---

### 11. Verify and Activate 2FA
Verifies the scanned code to activate 2FA for the account.
* **URL:** `/api/v1/auth/2fa/verify`
* **Method:** `POST`
* **Headers Required:** `Authorization: Bearer <accessToken>`
* **Body Parameters:**
  - `code` (string, 6-digit TOTP code, required)

#### Sample Request Body
```json
{
  "code": "123456"
}
```

#### Sample Response (200 OK)
```json
{
  "success": true,
  "message": "2FA successfully activated",
  "data": null
}
```

---

### 12. Verify 2FA Login Challenge
Completes the login sequence if 2FA is enabled.
* **URL:** `/api/v1/auth/2fa/login`
* **Method:** `POST`
* **Body Parameters:**
  - `tempToken` (string, tempToken returned from `/login`, required)
  - `code` (string, 6-digit TOTP code, required)

#### Sample Request Body
```json
{
  "tempToken": "eyJhbGciOiJIUzI1NiIsInR5c...",
  "code": "123456"
}
```

#### Sample Response (200 OK)
Returns standard session payload with access token and cookie refreshToken, matching the User Login response schema.

---

## Phase 3 — Organizations, Workspaces, Roles, Permissions & Billing APIs

### 1. Create Organization
Registers a tenant organization.
* **URL:** `/api/v1/organizations`
* **Method:** `POST`
* **Headers Required:** `Authorization: Bearer <accessToken>`
* **Body Parameters:**
  - `name` (string, required)

#### Sample Request Body
```json
{
  "name": "Acme Corporation"
}
```

#### Sample Response (201 Created)
```json
{
  "success": true,
  "message": "Organization created successfully",
  "data": {
    "name": "Acme Corporation",
    "slug": "acme-corporation",
    "status": "trial",
    "billingPlan": "basic",
    "_id": "67a960c6bb802c92bfb30d40",
    "createdAt": "2026-08-10T05:25:26.547Z",
    "updatedAt": "2026-08-10T05:25:26.547Z"
  }
}
```

---

### 2. Get Organization Billing Plan
* **URL:** `/api/v1/organizations/:id/billing`
* **Method:** `GET`
* **Headers Required:** `Authorization: Bearer <accessToken>`

#### Sample Response (200 OK)
```json
{
  "success": true,
  "message": "Billing information retrieved successfully",
  "data": {
    "organizationId": "67a960c6bb802c92bfb30d40",
    "name": "Acme Corporation",
    "billingPlan": "basic",
    "status": "trial"
  }
}
```

---

### 3. Update Organization Billing Plan
* **URL:** `/api/v1/organizations/:id/billing`
* **Method:** `PUT`
* **Headers Required:** `Authorization: Bearer <accessToken>`
* **Body Parameters:**
  - `billingPlan` (string, enum: `basic`, `premium`, `enterprise`, required)

#### Sample Request Body
```json
{
  "billingPlan": "premium"
}
```

#### Sample Response (200 OK)
```json
{
  "success": true,
  "message": "Organization billing plan updated successfully",
  "data": {
    "_id": "67a960c6bb802c92bfb30d40",
    "name": "Acme Corporation",
    "slug": "acme-corporation",
    "status": "active",
    "billingPlan": "premium"
  }
}
```

---

### 4. Create Workspace
Registers a workspace under an organization. If `organizationId` is omitted, the system auto-provisions a default Organization named after the user. The creator is added as the `workspace_owner`. Requires verified email address.
* **URL:** `/api/v1/workspaces`
* **Method:** `POST`
* **Headers Required:** `Authorization: Bearer <accessToken>`
* **Body Parameters:**
  - `name` (string, required)
  - `organizationId` (string, optional)
  - `logoUrl` (string, optional)
  - `departments` (array of strings, optional)

#### Sample Request Body
```json
{
  "name": "Dev Engineering",
  "departments": ["Frontend", "Backend"]
}
```

#### Sample Response (201 Created)
```json
{
  "success": true,
  "message": "Workspace created successfully",
  "data": {
    "name": "Dev Engineering",
    "slug": "dev-engineering",
    "organizationId": "67a960c6bb802c92bfb30d40",
    "ownerId": "67a960c6b01bb3c669e87d06",
    "members": [
      {
        "userId": "67a960c6b01bb3c669e87d06",
        "role": "workspace_owner",
        "joinedAt": "2026-08-10T05:25:26.550Z"
      }
    ],
    "invitations": [],
    "departments": ["Frontend", "Backend"],
    "_id": "67a960c6bb802c92bfb30d43"
  }
}
```

---

### 5. Get My Workspaces
Lists all workspaces where the user is currently a registered member.
* **URL:** `/api/v1/workspaces`
* **Method:** `GET`
* **Headers Required:** `Authorization: Bearer <accessToken>`

#### Sample Response (200 OK)
```json
{
  "success": true,
  "message": "Workspaces retrieved successfully",
  "data": [
    {
      "_id": "67a960c6bb802c92bfb30d43",
      "name": "Dev Engineering",
      "slug": "dev-engineering",
      "organizationId": {
        "_id": "67a960c6bb802c92bfb30d40",
        "name": "Acme Corporation",
        "billingPlan": "premium"
      },
      "ownerId": {
        "_id": "67a960c6b01bb3c669e87d06",
        "name": "Alex Dev",
        "email": "alex@devfusion.com"
      }
    }
  ]
}
```

---

### 6. Get Workspace Details
Fetches membership profiles, invitations, and setup configs of a specific workspace. Accessible to members only.
* **URL:** `/api/v1/workspaces/:id`
* **Method:** `GET`
* **Headers Required:** `Authorization: Bearer <accessToken>`

#### Sample Response (200 OK)
Returns full workspace model object populating member user metadata (ID, name, email, avatar).

---

### 7. Update Workspace Settings
Updates settings. Restricted to `workspace_owner`.
* **URL:** `/api/v1/workspaces/:id`
* **Method:** `PUT`
* **Headers Required:** `Authorization: Bearer <accessToken>`
* **Body Parameters:**
  - `name` (string, optional)
  - `logoUrl` (string, optional)
  - `departments` (array of strings, optional)

#### Sample Response (200 OK)
Returns updated workspace document.

---

### 8. Delete Workspace
Deletes a workspace. Restricted to `workspace_owner`.
* **URL:** `/api/v1/workspaces/:id`
* **Method:** `DELETE`
* **Headers Required:** `Authorization: Bearer <accessToken>`

#### Sample Response (200 OK)
```json
{
  "success": true,
  "message": "Workspace deleted successfully",
  "data": null
}
```

---

### 9. Invite Workspace Member
Creates a membership invitation. Generates a unique invite link. Restricted to `workspace_owner` and `project_manager`.
* **URL:** `/api/v1/workspaces/:id/invite`
* **Method:** `POST`
* **Headers Required:** `Authorization: Bearer <accessToken>`
* **Body Parameters:**
  - `email` (string, required)
  - `role` (string, enum: `workspace_owner`, `project_manager`, `team_member`, `client`, required)
  - `department` (string, optional)

#### Sample Request Body
```json
{
  "email": "sam@devfusion.com",
  "role": "team_member",
  "department": "Frontend"
}
```

#### Sample Response (200 OK)
```json
{
  "success": true,
  "message": "Member invitation created successfully",
  "data": {
    "email": "sam@devfusion.com",
    "role": "team_member",
    "token": "555392199072e63911026726c73dc60bbbfa...",
    "inviteLink": "http://localhost:5000/api/v1/workspaces/join?token=555392199072e63911026726c73dc60bbbfa..."
  }
}
```

---

### 10. Join Workspace (Accept Invite)
Appends the authenticated user to the workspace members list using the invitation token.
* **URL:** `/api/v1/workspaces/join`
* **Method:** `POST`
* **Headers Required:** `Authorization: Bearer <accessToken>`
* **Body Parameters:**
  - `token` (string, required)

#### Sample Request Body
```json
{
  "token": "555392199072e63911026726c73dc60bbbfa..."
}
```

#### Sample Response (200 OK)
```json
{
  "success": true,
  "message": "Joined workspace successfully",
  "data": {
    "workspaceId": "67a960c6bb802c92bfb30d43",
    "name": "Dev Engineering",
    "role": "team_member"
  }
}
```

---

### 11. Update Member Role
Modifies the role of a workspace member. Restricted to `workspace_owner` (and workspace owner cannot demote themselves).
* **URL:** `/api/v1/workspaces/:id/members/:userId/role`
* **Method:** `PUT`
* **Headers Required:** `Authorization: Bearer <accessToken>`
* **Body Parameters:**
  - `role` (string, enum: `workspace_owner`, `project_manager`, `team_member`, `client`, required)

#### Sample Request Body
```json
{
  "role": "project_manager"
}
```

#### Sample Response (200 OK)
Returns updated workspace document.

---

### 12. Remove Member
Expels a member from the workspace. Restricted to `workspace_owner`.
* **URL:** `/api/v1/workspaces/:id/members/:userId`
* **Method:** `DELETE`
* **Headers Required:** `Authorization: Bearer <accessToken>`

#### Sample Response (200 OK)
Returns updated workspace document.

---

### 13. Get System Permissions
Lists all available platform resources and permission operations.
* **URL:** `/api/v1/permissions`
* **Method:** `GET`
* **Headers Required:** `Authorization: Bearer <accessToken>`

#### Sample Response (200 OK)
```json
{
  "success": true,
  "message": "Permissions retrieved successfully",
  "data": [
    {
      "_id": "67a960b4afbc92496bf7cedb",
      "resource": "projects",
      "action": "create",
      "description": "Create Projects"
    }
  ]
}
```

---

### 14. Get Roles
Lists system default roles and custom workspace-level roles.
* **URL:** `/api/v1/roles`
* **Method:** `GET`
* **Query Parameters:**
  - `workspaceId` (string, optional - filters to include custom roles for this workspace)
* **Headers Required:** `Authorization: Bearer <accessToken>`

---

### 15. Create Custom Workspace Role
Registers a custom workspace role mapping permission ObjectIds. Restricted to `workspace_owner`.
* **URL:** `/api/v1/roles`
* **Method:** `POST`
* **Headers Required:** `Authorization: Bearer <accessToken>`
* **Body Parameters:**
  - `name` (string, required)
  - `description` (string, optional)
  - `workspaceId` (string, required)
  - `permissions` (array of permission ObjectIds, required)

#### Sample Request Body
```json
{
  "name": "Release Engineer",
  "description": "Manages builds and releases",
  "workspaceId": "67a960c6bb802c92bfb30d43",
  "permissions": ["67a960b4afbc92496bf7cedb"]
}
```

#### Sample Response (211 Created)
```json
{
  "success": true,
  "message": "Custom role created successfully",
  "data": {
    "_id": "67a960c6bb802c92bfb30d77",
    "name": "Release Engineer",
    "description": "Manages builds and releases",
    "workspaceId": "67a960c6bb802c92bfb30d43",
    "permissions": [
      {
        "_id": "67a960b4afbc92496bf7cedb",
        "resource": "projects",
        "action": "create",
        "description": "Create Projects"
      }
    ]
  }
}
```
