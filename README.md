# Edvyro Secure Application Integration

An internship board frontend connected to an Express API, with a secure application form (client and server validation), rate limiting, secure headers and parameterized SQL queries. Data is stored in SQLite.

## Features
- Internship list loaded from the API with loading, empty, failure and retry states
- Search, domain filter and pagination
- Application form (dialog) validated on the client and again on the server
- Duplicate applications blocked (409), field-level server errors (400)
- Rate limits, secure headers, parameterized queries, request size limit
- Automated tests (22) using the built-in Node test runner

## Setup and Run
Requires Node.js 22.13 or newer.
```
npm install
npm start
```
Open http://localhost:3000 (the API and the frontend are served by the same server).

Run the tests:
```
npm test
```
Node may print an ExperimentalWarning about SQLite. This is expected.

To reset the data: stop the server, delete internships.db and start again.

## API
| Method | Path | Description | Success |
|---|---|---|---|
| GET | /api/internships | List with page, limit, domain, search | 200 |
| GET | /api/internships/:id | One internship | 200 |
| GET | /api/domains | Distinct domains | 200 |
| POST | /api/applications | Submit an application | 201 |

Errors use the format: { "error": { "code": "...", "message": "...", "details": ... } }
Status codes: 400 validation or invalid JSON, 404 not found, 409 already applied, 413 body too large, 429 rate limited, 500 server error.

## Application Validation (client and server)
| Field | Rule |
|---|---|
| internship_id | positive integer of an existing internship |
| full_name | 2 to 80 characters: letters, spaces, dots, apostrophes, hyphens |
| email | valid email, max 254 characters, stored in lowercase |
| phone | 10 to 15 digits, optional + , spaces and hyphens allowed |
| message | optional, max 500 characters |

## Security
See SECURITY_CHECKLIST.md. Summary: parameterized queries, server-side validation, rate limiting (100 requests per minute on /api, 5 applications per 10 minutes), secure headers including a Content Security Policy, a 10 KB body limit, and XSS-safe rendering (textContent only).

The application limit can be changed with the environment variable APPLY_RATE_MAX, for example: APPLY_RATE_MAX=20 npm start

## Test Report
See TEST_REPORT.md.

## Project Structure
- server.js : app setup, middleware, error handling
- src/routes.js : routes and application rate limit
- src/controllers.js : request handlers
- src/validate.js : validation rules
- src/repository.js : parameterized database queries
- src/security.js : secure headers and rate limiter
- src/db.js : SQLite connection, schema and seeding
- schema.sql, seed.json : schema and sample data
- public/ : frontend (index.html, style.css, app.js)
- test/app.test.js : automated tests
