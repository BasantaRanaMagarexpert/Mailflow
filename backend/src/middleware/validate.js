import { AppError } from '../utils/appError.js';

/**
 * Validates body, query and params with Zod and exposes the parsed result as
 * req.validated.{body,query,params}. Controllers must read from req.validated.
 */
export const validate = (schemas) => (req, _res, next) => {
  const validated = {};
  for (const part of ['body', 'query', 'params']) {
    if (!schemas[part]) continue;
    const result = schemas[part].safeParse(req[part] ?? {});
    if (!result.success) {
      const { fieldErrors, formErrors } = result.error.flatten();
      const first = Object.values(fieldErrors).flat()[0] ?? formErrors[0];
      throw new AppError(400, 'VALIDATION_ERROR', first ?? 'Please check the form and try again.', fieldErrors);
    }
    validated[part] = result.data;
  }
  req.validated = validated;
  next();
};
