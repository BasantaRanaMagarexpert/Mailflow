export function PermissionList({ permissions }) {
  if (!permissions.length) return <p className="muted">This account has no administrative permissions.</p>;

  const groups = permissions.reduce((acc, code) => {
    const [category] = code.split('.');
    (acc[category] ??= []).push(code);
    return acc;
  }, {});

  return (
    <dl className="perm-groups">
      {Object.entries(groups).map(([category, codes]) => (
        <div key={category} className="perm-group">
          <dt>{category.replace('_', ' ')}</dt>
          <dd>
            {codes.map((code) => (
              <code key={code} className="chip">{code.slice(category.length + 1)}</code>
            ))}
          </dd>
        </div>
      ))}
    </dl>
  );
}
