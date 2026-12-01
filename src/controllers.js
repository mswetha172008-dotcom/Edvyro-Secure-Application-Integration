const repository = require("./repository");
const {
  validateApplication,
  parsePagination,
  parseId,
} = require("./validate");

function sendError(res, status, code, message, details) {
  const error = { code, message };
  if (details) error.details = details;
  return res.status(status).json({ error });
}

function listInternships(req, res) {
  const { page, limit, errors } = parsePagination(req.query);
  if (errors.length > 0) {
    return sendError(res, 400, "VALIDATION_ERROR", "Invalid query parameters", errors);
  }

  const domain = typeof req.query.domain === "string" ? req.query.domain.trim() : "";
  const search = typeof req.query.search === "string" ? req.query.search.trim() : "";

  const { data, total } = repository.list({ page, limit, domain, search });
  res.json({
    data,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
}

function listDomains(req, res) {
  res.json({ data: repository.domains() });
}

function getInternship(req, res) {
  const id = parseId(req.params.id);
  if (!id) {
    return sendError(res, 400, "INVALID_ID", "id must be a positive integer");
  }
  const internship = repository.getById(id);
  if (!internship) {
    return sendError(res, 404, "NOT_FOUND", `Internship ${id} not found`);
  }
  res.json({ data: internship });
}

function createApplication(req, res) {
  const { errors, value } = validateApplication(req.body);
  if (Object.keys(errors).length > 0) {
    return sendError(
      res,
      400,
      "VALIDATION_ERROR",
      "Please correct the highlighted fields",
      errors
    );
  }

  if (!repository.getById(value.internship_id)) {
    return sendError(res, 404, "NOT_FOUND", "Internship not found");
  }
  if (repository.applicationExists(value.internship_id, value.email)) {
    return sendError(
      res,
      409,
      "ALREADY_APPLIED",
      "You have already applied for this internship"
    );
  }

  try {
    const created = repository.createApplication(value);
    return res.status(201).json({ data: created });
  } catch (error) {
    if (/UNIQUE/i.test(String(error.message))) {
      return sendError(
        res,
        409,
        "ALREADY_APPLIED",
        "You have already applied for this internship"
      );
    }
    throw error;
  }
}

module.exports = {
  listInternships,
  listDomains,
  getInternship,
  createApplication,
};
