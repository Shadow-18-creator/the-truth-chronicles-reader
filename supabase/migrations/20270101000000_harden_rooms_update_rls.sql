-- =============================================================================
-- Harden public.rooms UPDATE RLS so authors cannot self-publish, feature,
-- or reassign ownership directly from the client.
-- Super admins and service_role retain full control.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.prevent_author_room_privilege_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Allow service_role (server functions / provisioning agent) and super admins.
  IF current_setting('request.jwt.claim.role', true) = 'service_role'
     OR public.is_super_admin((select auth.uid())) THEN
    RETURN NEW;
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    RAISE EXCEPTION 'Forbidden: only provisioning or a Super Admin can change sanctuary status.';
  END IF;

  IF NEW.is_featured IS DISTINCT FROM OLD.is_featured THEN
    RAISE EXCEPTION 'Forbidden: only a Super Admin can change featured status.';
  END IF;

  IF NEW.author_id IS DISTINCT FROM OLD.author_id THEN
    RAISE EXCEPTION 'Forbidden: only a Super Admin can reassign sanctuary ownership.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS rooms_prevent_privilege_escalation ON public.rooms;
CREATE TRIGGER rooms_prevent_privilege_escalation
  BEFORE UPDATE ON public.rooms
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_author_room_privilege_escalation();
