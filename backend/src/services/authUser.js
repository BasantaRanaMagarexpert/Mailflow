import { pickPrimaryRole } from '../config/permissions.js';

// Prisma include used whenever we need a user together with roles and permissions.
export const USER_AUTH_INCLUDE = {
  userRoles: {
    include: {
      role: { include: { rolePermissions: { include: { permission: true } } } },
    },
  },
};

/** Shape sent to the frontend and attached to req.auth. Never includes secrets. */
export function toAuthUser(user) {
  const roles = user.userRoles.map((entry) => entry.role.name);
  const permissions = new Set();
  for (const entry of user.userRoles) {
    for (const grant of entry.role.rolePermissions) permissions.add(grant.permission.code);
  }
  return {
    id: user.id,
    email: user.email,
    username: user.username,
    displayName: user.displayName,
    signature: user.signature ?? '',
    status: user.status,
    roles,
    primaryRole: pickPrimaryRole(roles),
    permissions: [...permissions].sort(),
  };
}
