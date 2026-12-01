process.env.DB_PATH = ":memory:";

const test = require("node:test");
const assert = require("node:assert/strict");

const controllers = require("../src/controllers");
const repository = require("../src/repository");
const { securityHeaders, createRateLimiter } = require("../src/security");
const {
  validateApplication,
  parsePagination,
  parseId,
} = require("../src/validate");

function mockRes() {
  const res = { statusCode: 200, body: undefined, headers: {} };
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (body) => {
    res.body = body;
    return res;
  };
  res.setHeader = (name, value) => {
    res.headers[name] = value;
  };
  return res;
}

const validApplication = {
  internship_id: 1,
  full_name: "Swetha M",
  email: "Swetha@Example.com",
  phone: "+91 98765 43210",
  message: "I am excited about this role.",
};

// ---------- Validation ----------

test("validation: accepts a valid application and normalises values", () => {
  const { errors, value } = validateApplication(validApplication);
  assert.deepEqual(errors, {});
  assert.equal(value.email, "swetha@example.com");
  assert.equal(value.full_name, "Swetha M");
});

test("validation: accepts names with spaces, dots and Tamil letters", () => {
  assert.deepEqual(
    validateApplication({ ...validApplication, full_name: "A. P. J. Kumar" }).errors,
    {}
  );
  assert.deepEqual(
    validateApplication({ ...validApplication, full_name: "ஸ்வேதா" }).errors,
    {}
  );
});

test("validation: rejects bad name, email, phone and internship id", () => {
  const { errors } = validateApplication({
    internship_id: "1",
    full_name: "A",
    email: "not-an-email",
    phone: "12345",
  });
  assert.ok(errors.internship_id);
  assert.ok(errors.full_name);
  assert.ok(errors.email);
  assert.ok(errors.phone);
});

test("validation: rejects scripts and SQL in the name field", () => {
  for (const name of ["<script>alert(1)</script>", "Robert'); DROP TABLE x;--"]) {
    const { errors } = validateApplication({ ...validApplication, full_name: name });
    assert.ok(errors.full_name, `should reject ${name}`);
  }
});

test("validation: rejects an over-long message and non-string types", () => {
  assert.ok(
    validateApplication({ ...validApplication, message: "x".repeat(501) }).errors.message
  );
  assert.ok(validateApplication({ ...validApplication, message: 42 }).errors.message);
  assert.ok(validateApplication({ ...validApplication, email: ["a@b.co"] }).errors.email);
});

test("validation: rejects non-object bodies", () => {
  for (const body of [undefined, null, "text", [1, 2]]) {
    assert.ok(validateApplication(body).errors.body);
  }
});

test("validation: pagination and id parsing", () => {
  assert.deepEqual(parsePagination({}), { page: 1, limit: 10, errors: [] });
  assert.equal(parsePagination({ page: "0", limit: "500" }).errors.length, 2);
  assert.equal(parseId("5"), 5);
  assert.equal(parseId("abc"), null);
  assert.equal(parseId("-3"), null);
});

// ---------- Security middleware ----------

test("security: sets secure response headers", () => {
  const res = mockRes();
  let called = false;
  securityHeaders({}, res, () => {
    called = true;
  });
  assert.ok(called);
  assert.match(res.headers["Content-Security-Policy"], /default-src 'self'/);
  assert.equal(res.headers["X-Content-Type-Options"], "nosniff");
  assert.equal(res.headers["X-Frame-Options"], "DENY");
  assert.equal(res.headers["Referrer-Policy"], "no-referrer");
});

test("security: rate limiter blocks after the limit and resets after the window", () => {
  let time = 1000;
  const limiter = createRateLimiter({ windowMs: 60000, max: 3, now: () => time });
  const req = { ip: "1.2.3.4" };

  for (let i = 0; i < 3; i += 1) {
    const res = mockRes();
    let passed = false;
    limiter(req, res, () => {
      passed = true;
    });
    assert.ok(passed, `request ${i + 1} should pass`);
  }

  const blocked = mockRes();
  let reachedNext = false;
  limiter(req, blocked, () => {
    reachedNext = true;
  });
  assert.equal(reachedNext, false);
  assert.equal(blocked.statusCode, 429);
  assert.equal(blocked.body.error.code, "RATE_LIMITED");
  assert.ok(Number(blocked.headers["Retry-After"]) >= 1);

  const otherIp = mockRes();
  let otherPassed = false;
  limiter({ ip: "9.9.9.9" }, otherIp, () => {
    otherPassed = true;
  });
  assert.ok(otherPassed, "a different client is not blocked");

  time += 61000;
  const afterReset = mockRes();
  let resetPassed = false;
  limiter(req, afterReset, () => {
    resetPassed = true;
  });
  assert.ok(resetPassed, "allowed again after the window");
});

// ---------- API handlers with the real SQLite database ----------

test("api: lists seeded internships with pagination metadata", () => {
  const res = mockRes();
  controllers.listInternships({ query: {} }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.data.length, 8);
  assert.deepEqual(res.body.pagination, { page: 1, limit: 10, total: 8, totalPages: 1 });
  assert.deepEqual(res.body.data[0].skills, ["HTML", "CSS", "JavaScript"]);
});

test("api: paginates, filters by domain and searches", () => {
  let res = mockRes();
  controllers.listInternships({ query: { page: "2", limit: "3" } }, res);
  assert.equal(res.body.data.length, 3);
  assert.equal(res.body.data[0].id, 4);
  assert.equal(res.body.pagination.totalPages, 3);

  res = mockRes();
  controllers.listInternships({ query: { domain: "design" } }, res);
  assert.equal(res.body.pagination.total, 2);

  res = mockRes();
  controllers.listInternships({ query: { search: "python" } }, res);
  assert.equal(res.body.pagination.total, 3);
});

test("api: rejects invalid pagination with 400", () => {
  const res = mockRes();
  controllers.listInternships({ query: { page: "0", limit: "500" } }, res);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.error.code, "VALIDATION_ERROR");
});

test("api: SQL injection in search is treated as plain text", () => {
  const res = mockRes();
  controllers.listInternships(
    { query: { search: "'; DROP TABLE internships; --" } },
    res
  );
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.pagination.total, 0);

  const after = mockRes();
  controllers.listInternships({ query: {} }, after);
  assert.equal(after.body.pagination.total, 8, "table still has all rows");
});

test("api: LIKE wildcards in search are escaped", () => {
  const res = mockRes();
  controllers.listInternships({ query: { search: "%" } }, res);
  assert.equal(res.body.pagination.total, 0);
});

test("api: lists distinct domains", () => {
  const res = mockRes();
  controllers.listDomains({}, res);
  assert.deepEqual(res.body.data, [
    "Cloud Computing",
    "Data Science",
    "Design",
    "Marketing",
    "Web Development",
  ]);
});

test("api: gets one internship, 404 for unknown, 400 for bad id", () => {
  let res = mockRes();
  controllers.getInternship({ params: { id: "2" } }, res);
  assert.equal(res.body.data.company, "InsightWorks");

  res = mockRes();
  controllers.getInternship({ params: { id: "999" } }, res);
  assert.equal(res.statusCode, 404);

  res = mockRes();
  controllers.getInternship({ params: { id: "1; DROP TABLE internships" } }, res);
  assert.equal(res.statusCode, 400);
});

test("api: creates an application (201) without echoing the phone number", () => {
  const res = mockRes();
  controllers.createApplication({ body: validApplication }, res);
  assert.equal(res.statusCode, 201);
  assert.equal(res.body.data.email, "swetha@example.com");
  assert.equal(res.body.data.phone, undefined);
  assert.ok(res.body.data.id);
});

test("api: duplicate application returns 409", () => {
  const res = mockRes();
  controllers.createApplication({ body: validApplication }, res);
  assert.equal(res.statusCode, 409);
  assert.equal(res.body.error.code, "ALREADY_APPLIED");
});

test("api: the same person can apply to a different internship", () => {
  const res = mockRes();
  controllers.createApplication({ body: { ...validApplication, internship_id: 2 } }, res);
  assert.equal(res.statusCode, 201);
});

test("api: server-side validation returns field errors with 400", () => {
  const res = mockRes();
  controllers.createApplication(
    { body: { internship_id: 1, full_name: "", email: "bad", phone: "1" } },
    res
  );
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.error.code, "VALIDATION_ERROR");
  assert.ok(res.body.error.details.full_name);
  assert.ok(res.body.error.details.email);
  assert.ok(res.body.error.details.phone);
});

test("api: applying to an unknown internship returns 404", () => {
  const res = mockRes();
  controllers.createApplication({ body: { ...validApplication, internship_id: 999 } }, res);
  assert.equal(res.statusCode, 404);
});

test("api: duplicate check is per internship and email", () => {
  assert.equal(repository.applicationExists(1, "swetha@example.com"), true);
  assert.equal(repository.applicationExists(3, "swetha@example.com"), false);
});
