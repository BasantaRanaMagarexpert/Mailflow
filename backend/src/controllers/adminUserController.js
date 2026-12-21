import { env } from '../config/env.js';
import { ROLE_META, getAssignableRoles } from '../config/permissions.js';
import { createUserAsActor, listUsers } from '../services/userService.js';

/** Everything the "Create user" form needs, computed from the caller's own permissions. */
export function userOptions(req, res) {
  const assignableRoles = getAssignableRoles(req.auth.user.permissions).map((name) => ({
    name,
    label: ROLE_META[name].label,
    description: ROLE_META[name].description,
  }));
  res.json({ mailDomain: env.MAIL_DOMAIN, mailMode: env.MAIL_MODE, assignableRoles });
}

export async function list(req, res) {
  res.json(await listUsers(req.validated.query));
}

export async function create(req, res) {
  const user = await createUserAsActor(req.auth.user, req.validated.body, req);
  res.status(201).json({ user });
}
