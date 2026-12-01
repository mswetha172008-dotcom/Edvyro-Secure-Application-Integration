const db = require("./db");

function toApi(row) {
  return { ...row, skills: JSON.parse(row.skills) };
}

function list({ page, limit, domain, search }) {
  const filters = [];
  const params = [];

  if (domain) {
    filters.push("LOWER(domain) = LOWER(?)");
    params.push(domain);
  }
  if (search) {
    filters.push(
      "(LOWER(title) LIKE ? ESCAPE '\\' OR LOWER(company) LIKE ? ESCAPE '\\' OR LOWER(skills) LIKE ? ESCAPE '\\')"
    );
    const term = `%${search.toLowerCase().replace(/[\\%_]/g, "\\$&")}%`;
    params.push(term, term, term);
  }

  const where = filters.length > 0 ? `WHERE ${filters.join(" AND ")}` : "";

  const { total } = db
    .prepare(`SELECT COUNT(*) AS total FROM internships ${where}`)
    .get(...params);

  const rows = db
    .prepare(`SELECT * FROM internships ${where} ORDER BY id LIMIT ? OFFSET ?`)
    .all(...params, limit, (page - 1) * limit);

  return { data: rows.map(toApi), total };
}

function getById(id) {
  const row = db.prepare("SELECT * FROM internships WHERE id = ?").get(id);
  return row ? toApi(row) : null;
}

function domains() {
  return db
    .prepare("SELECT DISTINCT domain FROM internships ORDER BY domain")
    .all()
    .map((row) => row.domain);
}

function applicationExists(internshipId, email) {
  const row = db
    .prepare("SELECT 1 AS found FROM applications WHERE internship_id = ? AND email = ?")
    .get(internshipId, email);
  return Boolean(row);
}

function createApplication(application) {
  const result = db
    .prepare(
      "INSERT INTO applications (internship_id, full_name, email, phone, message) VALUES (?, ?, ?, ?, ?)"
    )
    .run(
      application.internship_id,
      application.full_name,
      application.email,
      application.phone,
      application.message
    );
  const row = db
    .prepare(
      "SELECT id, internship_id, full_name, email, created_at FROM applications WHERE id = ?"
    )
    .get(Number(result.lastInsertRowid));
  return { ...row };
}

module.exports = {
  list,
  getById,
  domains,
  applicationExists,
  createApplication,
};
