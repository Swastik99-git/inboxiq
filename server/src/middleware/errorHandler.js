// One place that turns ANY error into a clean JSON response.
// The decision of WHAT to show lives in utils/publicError.js.

import { toPublicError } from "../utils/publicError.js";

export function errorHandler(err, req, res, next) {
  const { status, body } = toPublicError(err);

  // If a stream already started, we can't change the status code anymore.
  if (res.headersSent) {
    return res.end();
  }

  res.status(status).json(body);
}
