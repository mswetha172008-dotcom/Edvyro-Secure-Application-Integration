const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");

const root = path.join(__dirname, "..");
const dbFile = process.env.DB_PATH || path.join(root, "internships.db");

const db = new DatabaseSync(dbFile);
db.exec(fs.readFileSync(path.join(root, "schema.sql"), "utf8"));

function seedIfEmpty() {
  const { count } = db.prepare("SELECT COUNT(*) AS count FROM internships").get();
  if (count > 0) return;

  const records = JSON.parse(
    fs.readFileSync(path.join(root, "seed.json"), "utf8")
  );
  const insert = db.prepare(
    "INSERT INTO internships (title, company, domain, location, duration_months, skills) VALUES (?, ?, ?, ?, ?, ?)"
  );

  db.exec("BEGIN");
  try {
    for (const r of records) {
      insert.run(
        r.title,
        r.company,
        r.domain,
        r.location,
        r.duration_months,
        JSON.stringify(r.skills)
      );
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  console.log(`Seeded ${records.length} internships`);
}

seedIfEmpty();

module.exports = db;
