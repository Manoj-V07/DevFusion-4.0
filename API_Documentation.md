# DevFusion API Documentation — Phase 1: Backend Foundation

This document details the APIs deployed in **Phase 1 — Backend Foundation, Database & Core Architecture**.

## 1. System Health Check API

Retrieves operational status metrics of the Express backend and the connected MongoDB database instance.

* **URL:** `/api/v1/health`
* **Method:** `GET`
* **Headers Required:** None
* **Authentication:** None (Public)
* **Rate Limiting:** Applies (100 requests per 15 minutes per IP)

### Sample Input
No request body or query parameters are required.

```bash
curl -X GET http://localhost:5000/api/v1/health
```

### Expected Output (200 OK — Healthy Status)
```json
{
  "success": true,
  "message": "System is healthy",
  "data": {
    "status": "UP",
    "uptime": 122.7188403,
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

### Expected Output (503 Service Unavailable — Unhealthy Database Status)
Returned if MongoDB is disconnected.
```json
{
  "success": false,
  "message": "Database connection is unhealthy",
  "errors": {
    "status": "UP",
    "uptime": 45.1283,
    "nodeVersion": "v22.13.1",
    "env": "development",
    "memoryUsage": {
      "rss": "68.42 MB",
      "heapTotal": "25.10 MB",
      "heapUsed": "21.15 MB"
    },
    "database": {
      "status": "disconnected",
      "isConnected": false
    }
  }
}
```

---

## 2. Swagger API Documentation

Serves the interactive OpenAPI 3.0 documentation interface generated dynamically from route annotations.

* **URL:** `/api-docs` (Redirects to `/api-docs/`)
* **Method:** `GET`
* **Headers Required:** None
* **Authentication:** None (Public)

### Sample Input
No request body or parameters required. Hit directly in the browser.

```bash
curl -I http://localhost:5000/api-docs/
```

### Expected Output (200 OK — HTML interface)
Returns a HTML document serving the Swagger UI scripts and styled markup.
```http
HTTP/1.1 200 OK
Content-Type: text/html; charset=utf-8
Content-Security-Policy: default-src 'self'; ...
...
```
*(Dynamic OpenAPI documentation renders in the web browser)*
