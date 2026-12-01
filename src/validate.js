const NAME_PATTERN = /^\p{L}[\p{L}\p{M} .'-]{1,79}$/u;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_PATTERN = /^\+?[0-9][0-9 -]{8,18}[0-9]$/;

function validateApplication(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { errors: { body: "Request body must be a JSON object" } };
  }

  const errors = {};

  const internshipId = body.internship_id;
  if (!Number.isInteger(internshipId) || internshipId < 1) {
    errors.internship_id = "Choose a valid internship";
  }

  const fullName =
    typeof body.full_name === "string"
      ? body.full_name.trim().replace(/\s+/g, " ")
      : "";
  if (!NAME_PATTERN.test(fullName)) {
    errors.full_name = "Enter your full name (2 to 80 letters)";
  }

  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    errors.email = "Enter a valid email address";
  }

  const phone = typeof body.phone === "string" ? body.phone.trim() : "";
  const digits = phone.replace(/\D/g, "");
  if (!PHONE_PATTERN.test(phone) || digits.length < 10 || digits.length > 15) {
    errors.phone = "Enter a valid phone number (10 to 15 digits)";
  }

  let message = "";
  if (body.message !== undefined && body.message !== null) {
    if (typeof body.message !== "string" || body.message.trim().length > 500) {
      errors.message = "Message must be 500 characters or fewer";
    } else {
      message = body.message.trim();
    }
  }

  if (Object.keys(errors).length > 0) return { errors };

  return {
    errors: {},
    value: {
      internship_id: internshipId,
      full_name: fullName,
      email,
      phone,
      message,
    },
  };
}

function parsePagination(query) {
  const page = Number(query.page ?? 1);
  const limit = Number(query.limit ?? 10);
  const errors = [];
  if (!Number.isInteger(page) || page < 1) {
    errors.push("page must be a positive integer");
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
    errors.push("limit must be an integer between 1 and 50");
  }
  return { page, limit, errors };
}

function parseId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

module.exports = { validateApplication, parsePagination, parseId };
