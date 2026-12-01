# Test Report

## Automated tests
Command: npm test (Node.js built-in test runner)

Result: 22 tests, 22 passed, 0 failed

| Area | Tests | What is covered |
|---|---|---|
| Validation | 7 | valid application, Tamil and dotted names, bad name/email/phone/id, script and SQL text in the name, long message and wrong types, non-object bodies, pagination and id parsing |
| Security middleware | 2 | secure headers are set, rate limiter blocks after the limit, resets after the window and does not block other clients |
| API with SQLite | 13 | list and pagination metadata, pagination/domain filter/search, invalid pagination (400), SQL injection in search, LIKE wildcard escape, domains, get one (200/404/400), create application (201), duplicate (409), same person on another internship, server field errors (400), unknown internship (404), duplicate check |

## Manual checks (browser, npm start)
- [ ] Internships load and cards are shown
- [ ] Loading placeholders appear while loading
- [ ] Stopping the server shows the failure message and Try again works after restarting
- [ ] Searching for "xyz" shows the empty state
- [ ] Empty or invalid form fields show messages and are not sent to the server
- [ ] A valid application shows the success message
- [ ] Applying twice with the same email shows "You have already applied"
- [ ] The sixth application within 10 minutes shows the "Too many attempts" message
- [ ] The whole flow works with the keyboard only (Tab, Enter, Escape)

## Notes
The in-memory rate limiter resets when the server restarts.
