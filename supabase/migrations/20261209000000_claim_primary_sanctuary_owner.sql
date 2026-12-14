-- Register "The Boy Who Saw The Truth" sanctuary under the platform Super Admin
UPDATE public.rooms AS r
SET
  author_id = admin_role.user_id,
  author_name = COALESCE(
    NULLIF(TRIM(p.display_name), ''),
    NULLIF(TRIM(p.username), ''),
    'Super Admin'
  ),
  updated_at = now()
FROM (
  SELECT user_id
  FROM public.user_roles
  WHERE role IN ('super_admin', 'admin')
  ORDER BY created_at ASC
  LIMIT 1
) AS admin_role
LEFT JOIN public.profiles AS p ON p.id = admin_role.user_id
WHERE r.slug = 'the-boy-who-saw-the-truth';
