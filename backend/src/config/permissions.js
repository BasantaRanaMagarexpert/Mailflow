// Single catalog of roles and permissions.
//
// The seed script copies this catalog into PostgreSQL. At runtime the API reads
// permissions from the database, so the database is the source of truth. This
// file is only the default starting point.
//
// Role assignment is permission-based: "roles.assign.SUPPORT" lets an actor
// create or promote someone to SUPPORT. SUPER_ADMIN is intentionally not
// assignable through the API; it is created by the seed script only. That
// prevents privilege escalation through the admin UI.

export const ROLES = Object.freeze({
  SUPER_ADMIN: 'SUPER_ADMIN',
  ADMIN: 'ADMIN',
  SUPPORT: 'SUPPORT',
  USER: 'USER',
});

export const ROLE_META = Object.freeze({
  SUPER_ADMIN: {
    label: 'Super admin',
    rank: 100,
    description: 'Full platform control, including administrators, settings and audit logs.',
    home: '/admin/dashboard',
  },
  ADMIN: {
    label: 'Admin',
    rank: 80,
    description: 'Manages users, quotas and account status. Creates Support and User accounts.',
    home: '/admin/dashboard',
  },
  SUPPORT: {
    label: 'Support',
    rank: 50,
    description: 'Helps with account problems. Sees account details and message metadata, never private content.',
    home: '/support/dashboard',
  },
  USER: {
    label: 'User',
    rank: 10,
    description: 'Uses their own mailbox and account settings.',
    home: '/mail/inbox',
  },
});

export const ASSIGNABLE_ROLE_NAMES = Object.freeze(['ADMIN', 'SUPPORT', 'USER']);

export const PERMISSIONS = Object.freeze([
  { code: 'dashboard.view_stats', category: 'dashboard', description: 'View platform statistics' },
  { code: 'support.dashboard', category: 'support', description: 'Open the support dashboard' },

  { code: 'users.read', category: 'users', description: 'View user accounts' },
  { code: 'users.create', category: 'users', description: 'Create user accounts and their mailboxes' },
  { code: 'users.update', category: 'users', description: 'Edit user information' },
  { code: 'users.suspend', category: 'users', description: 'Suspend and activate accounts' },
  { code: 'users.delete', category: 'users', description: 'Delete accounts under the retention policy' },
  { code: 'users.reset_password', category: 'users', description: "Reset another user's password" },
  { code: 'users.manage_quota', category: 'users', description: 'Change mailbox quotas' },

  { code: 'roles.assign.USER', category: 'roles', description: 'Assign the USER role' },
  { code: 'roles.assign.SUPPORT', category: 'roles', description: 'Assign the SUPPORT role' },
  { code: 'roles.assign.ADMIN', category: 'roles', description: 'Assign the ADMIN role' },
  { code: 'roles.manage', category: 'roles', description: 'Manage roles and permissions' },

  { code: 'mailboxes.read', category: 'mailboxes', description: 'View mailboxes' },
  { code: 'mailboxes.manage', category: 'mailboxes', description: 'Manage mailbox settings' },

  { code: 'email.metadata.search', category: 'email', description: 'Search message metadata across mailboxes' },
  { code: 'email.content.inspect', category: 'email', description: 'Inspect private message content (reason required, always audited)' },

  { code: 'audit.read', category: 'audit', description: 'View audit logs' },
  { code: 'monitoring.view', category: 'monitoring', description: 'View server monitoring' },
  { code: 'storage.manage', category: 'storage', description: 'Manage storage settings' },
  { code: 'security.manage', category: 'security', description: 'Manage security settings' },
  { code: 'backups.manage', category: 'backups', description: 'Manage backup and recovery' },
  { code: 'settings.domain', category: 'settings', description: 'Configure domain settings' },
  { code: 'settings.mail_server', category: 'settings', description: 'Configure mail-server integration' },
  { code: 'settings.general', category: 'settings', description: 'Change general settings' },
]);

const ALL_PERMISSION_CODES = PERMISSIONS.map((permission) => permission.code);

export const DEFAULT_ROLE_PERMISSIONS = Object.freeze({
  SUPER_ADMIN: ALL_PERMISSION_CODES,
  ADMIN: [
    'dashboard.view_stats',
    'support.dashboard',
    'users.read',
    'users.create',
    'users.update',
    'users.suspend',
    'users.reset_password',
    'users.manage_quota',
    'roles.assign.USER',
    'roles.assign.SUPPORT', // admins can create Support staff accounts
    'mailboxes.read',
  ],
  SUPPORT: ['support.dashboard', 'users.read', 'mailboxes.read', 'email.metadata.search'],
  USER: [],
});

export const assignPermissionFor = (roleName) => `roles.assign.${roleName}`;

/** Roles an actor may assign, derived from the permissions loaded from the database. */
export function getAssignableRoles(permissionCodes) {
  const held = new Set(permissionCodes);
  return ASSIGNABLE_ROLE_NAMES.filter((roleName) => held.has(assignPermissionFor(roleName)));
}

/** Highest-ranked role wins when an account holds several. */
export function pickPrimaryRole(roleNames) {
  return [...roleNames].sort((a, b) => (ROLE_META[b]?.rank ?? 0) - (ROLE_META[a]?.rank ?? 0))[0] ?? null;
}

export const homePathFor = (roleNames) => ROLE_META[pickPrimaryRole(roleNames)]?.home ?? '/login';
