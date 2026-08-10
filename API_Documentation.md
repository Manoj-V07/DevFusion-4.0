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

#### Sample Response (211 Created)
Returns organization document.

---

### 2. Get Organization Billing Plan
* **URL:** `/api/v1/organizations/:id/billing`
* **Method:** `GET`
* **Headers Required:** `Authorization: Bearer <accessToken>`

---

### 3. Update Organization Billing Plan
* **URL:** `/api/v1/organizations/:id/billing`
* **Method:** `PUT`
* **Headers Required:** `Authorization: Bearer <accessToken>`
* **Body Parameters:**
  - `billingPlan` (string, enum: `basic`, `premium`, `enterprise`, required)

---

### 4. Create Workspace
Registers a workspace under an organization. The creator is added as the `workspace_owner`. Requires verified email address.
* **URL:** `/api/v1/workspaces`
* **Method:** `POST`
* **Headers Required:** `Authorization: Bearer <accessToken>`
* **Body Parameters:**
  - `name` (string, required)
  - `organizationId` (string, optional)
  - `logoUrl` (string, optional)
  - `departments` (array of strings, optional)

---

### 5. Get My Workspaces
Lists all workspaces where the user is currently a registered member.
* **URL:** `/api/v1/workspaces`
* **Method:** `GET`
* **Headers Required:** `Authorization: Bearer <accessToken>`

---

### 6. Get Workspace Details
* **URL:** `/api/v1/workspaces/:id`
* **Method:** `GET`
* **Headers Required:** `Authorization: Bearer <accessToken>`

---

### 7. Update Workspace Settings
Restricted to `workspace_owner`.
* **URL:** `/api/v1/workspaces/:id`
* **Method:** `PUT`
* **Headers Required:** `Authorization: Bearer <accessToken>`

---

### 8. Delete Workspace
Restricted to `workspace_owner`.
* **URL:** `/api/v1/workspaces/:id`
* **Method:** `DELETE`
* **Headers Required:** `Authorization: Bearer <accessToken>`

---

### 9. Invite Workspace Member
Creates a membership invitation. Restricted to `workspace_owner` and `project_manager`.
* **URL:** `/api/v1/workspaces/:id/invite`
* **Method:** `POST`
* **Headers Required:** `Authorization: Bearer <accessToken>`
* **Body Parameters:**
  - `email` (string, required)
  - `role` (string, enum: `workspace_owner`, `project_manager`, `team_member`, `client`, required)
  - `department` (string, optional)

---

### 10. Join Workspace (Accept Invite)
* **URL:** `/api/v1/workspaces/join`
* **Method:** `POST`
* **Headers Required:** `Authorization: Bearer <accessToken>`
* **Body Parameters:**
  - `token` (string, required)

---

### 11. Update Member Role
Modifies the role of a workspace member. Restricted to `workspace_owner`.
* **URL:** `/api/v1/workspaces/:id/members/:userId/role`
* **Method:** `PUT`
* **Headers Required:** `Authorization: Bearer <accessToken>`
* **Body Parameters:**
  - `role` (string, required)

---

### 12. Remove Member
Expels a member from the workspace. Restricted to `workspace_owner`.
* **URL:** `/api/v1/workspaces/:id/members/:userId`
* **Method:** `DELETE`
* **Headers Required:** `Authorization: Bearer <accessToken>`

---

### 13. Get System Permissions
* **URL:** `/api/v1/permissions`
* **Method:** `GET`
* **Headers Required:** `Authorization: Bearer <accessToken>`

---

### 14. Get Roles
* **URL:** `/api/v1/roles`
* **Method:** `GET`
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

---

## Phase 4 — Project, Milestone & Activity Management APIs

All endpoints are mounted relative to active workspaces.

### 1. Create Project
Registers a project inside the workspace. Logs `"project_created"`. Allowed for `workspace_owner` and `project_manager`.
* **URL:** `/api/v1/workspaces/:workspaceId/projects`
* **Method:** `POST`
* **Headers Required:** `Authorization: Bearer <accessToken>`
* **Body Parameters:**
  - `name` (string, required)
  - `description` (string, optional)
  - `status` (string, enum: `active`, `archived`, `completed`, optional, default: `active`)
  - `priority` (string, enum: `low`, `medium`, `high`, `urgent`, optional, default: `medium`)
  - `deadline` (date string, optional)
  - `members` (array of user IDs, optional)

#### Sample Request Body
```json
{
  "name": "SaaS Dashboard Project",
  "description": "Building project collaboration interface",
  "deadline": "2026-09-09T00:00:00.000Z"
}
```

#### Sample Response (201 Created)
```json
{
  "success": true,
  "message": "Project created successfully",
  "data": {
    "name": "SaaS Dashboard Project",
    "description": "Building project collaboration interface",
    "workspaceId": "67a9616bc7da87f71177d7b6",
    "ownerId": "67a9616986d0626a39430465",
    "members": [
      "67a9616986d0626a39430465"
    ],
    "status": "active",
    "priority": "medium",
    "deadline": "2026-09-09T05:28:11.584Z",
    "milestones": [],
    "_id": "67a9616bc7da87f71177d7cf",
    "createdAt": "2026-08-10T05:28:11.601Z",
    "updatedAt": "2026-08-10T05:28:11.601Z"
  }
}
```

---

### 2. Get Workspace Projects
Retrieves all projects within the workspace. Clients and Team Members only see projects they are members of. Workspace Owners/PMs see all workspace projects.
* **URL:** `/api/v1/workspaces/:workspaceId/projects`
* **Method:** `GET`
* **Headers Required:** `Authorization: Bearer <accessToken>`

---

### 3. Get Project Details
Fetches details of a specific project (populating member profiles and milestones). Requires project membership.
* **URL:** `/api/v1/workspaces/:workspaceId/projects/:id`
* **Method:** `GET`
* **Headers Required:** `Authorization: Bearer <accessToken>`

---

### 4. Update Project Details
Updates project configuration. Logs `"project_updated"`. Allowed for `workspace_owner`, `project_manager`, or the project owner.
* **URL:** `/api/v1/workspaces/:workspaceId/projects/:id`
* **Method:** `PUT`
* **Headers Required:** `Authorization: Bearer <accessToken>`
* **Body Parameters:**
  - `name`, `description`, `status`, `priority`, `deadline` (optional)

---

### 5. Delete Project
Purges a project. Logs `"project_deleted"`. Allowed for `workspace_owner` or project owner.
* **URL:** `/api/v1/workspaces/:workspaceId/projects/:id`
* **Method:** `DELETE`
* **Headers Required:** `Authorization: Bearer <accessToken>`

---

### 6. Add Project Members
Appends team members to the project. Logs `"project_members_added"`. Allowed for `workspace_owner`, `project_manager`, or project owner.
* **URL:** `/api/v1/workspaces/:workspaceId/projects/:id/members`
* **Method:** `POST`
* **Headers Required:** `Authorization: Bearer <accessToken>`
* **Body Parameters:**
  - `memberIds` (array of user ObjectIds, required)

#### Sample Request Body
```json
{
  "memberIds": ["67a960c6b01bb3c669e87d08"]
}
```

---

### 7. Remove Project Member
Expels a member from the project. Logs `"project_member_removed"`. Allowed for `workspace_owner`, `project_manager`, or project owner.
* **URL:** `/api/v1/workspaces/:workspaceId/projects/:id/members/:userId`
* **Method:** `DELETE`
* **Headers Required:** `Authorization: Bearer <accessToken>`

---

### 8. Create Project Milestone
Adds a planning milestone. Logs `"project_milestone_created"`. Allowed for `workspace_owner`, `project_manager`, or project owner.
* **URL:** `/api/v1/workspaces/:workspaceId/projects/:id/milestones`
* **Method:** `POST`
* **Headers Required:** `Authorization: Bearer <accessToken>`
* **Body Parameters:**
  - `title` (string, required)
  - `description` (string, optional)
  - `dueDate` (date string, optional)

#### Sample Request Body
```json
{
  "title": "Beta Milestone",
  "description": "Complete Beta features",
  "dueDate": "2026-08-20T00:00:00.000Z"
}
```

---

### 9. Update Milestone Status
Modifies milestone status. Logs `"project_milestone_updated"`.
* **URL:** `/api/v1/workspaces/:workspaceId/projects/:id/milestones/:milestoneId`
* **Method:** `PUT`
* **Headers Required:** `Authorization: Bearer <accessToken>`
* **Body Parameters:**
  - `status` (string, enum: `planned`, `in_progress`, `completed`, required)

#### Sample Request Body
```json
{
  "status": "completed"
}
```

---

### 10. Get Project Activities Timeline
Retrieves activity timeline logs scoped to a specific project.
* **URL:** `/api/v1/workspaces/:workspaceId/projects/:id/activities`
* **Method:** `GET`
* **Headers Required:** `Authorization: Bearer <accessToken>`

#### Sample Response (200 OK)
```json
{
  "success": true,
  "message": "Project activities retrieved successfully",
  "data": [
    {
      "_id": "67a9616cc7da87f71177d7ea",
      "userId": {
        "_id": "67a9616986d0626a39430465",
        "name": "Owner P4",
        "email": "owner-p4@devfusion.com"
      },
      "action": "project_milestone_updated",
      "description": "Updated milestone \"Beta Milestone\" status from \"planned\" to \"completed\" in project \"SaaS Dashboard Project\"",
      "workspaceId": "67a9616bc7da87f71177d7b6",
      "projectId": "67a9616bc7da87f71177d7cf",
      "createdAt": "2026-08-10T05:28:12.302Z"
    }
  ]
}
```

---

### 11. Get Workspace Activities Timeline
Retrieves workspace-wide activity logs.
* **URL:** `/api/v1/workspaces/:workspaceId/activities`
* **Method:** `GET`
* **Headers Required:** `Authorization: Bearer <accessToken>`
