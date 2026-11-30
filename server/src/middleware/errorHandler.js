const ApiError = require("../utils/ApiError");

function notFound(req, _res, next) {
  next(ApiError.notFound(`Route ${req.method} ${req.path} not found`));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, _next) {
  let status = err.statusCode || 500;
  let message = err.message;
  let errors = err.errors;

  // PostgreSQL errors (SQLSTATE codes).
  if (err.code === "22P02") {
    // invalid input syntax, e.g. a malformed uuid
    status = 400;
    message = "Invalid id";
    errors = undefined;
  } else if (err.code === "23505") {
    // unique violation
    status = 409;
    message = /roll/.test(err.constraint || "")
      ? "That roll number is already used in this section"
      : "A record with these details already exists";
    errors = undefined;
  } else if (err.code === "23503") {
    // foreign key violation: the record is still in use, or a reference is missing
    status = 409;
    message = "This record is linked to other records and can't be changed that way.";
    errors = undefined;
  } else if (err.code === "23514" || err.code === "22001" || err.code === "22003") {
    // check violation, value too long, number out of range
    status = 400;
    message = "Validation failed";
    errors = undefined;
  } else if (err.type === "entity.parse.failed") {
    status = 400;
    message = "Request body is not valid JSON";
  } else if (err.type === "entity.too.large") {
    status = 413;
    message = "Request body is too large";
  }

  if (status >= 500) {
    // pino-http logs the failed request; attach the error to it.
    if (req.log) req.log.error({ err }, "Unhandled error");
    // Never leak internals (stack traces, driver messages) to clients.
    message = "Something went wrong. Please try again.";
    errors = undefined;
  }

  const body = { success: false, message };
  if (errors) body.errors = errors;
  res.status(status).json(body);
}

module.exports = { notFound, errorHandler };
