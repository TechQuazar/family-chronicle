-- =============================================================================
-- Buds (Family Chronicle) — Supabase Initial Schema & RLS Migration
-- =============================================================================
-- Self-contained migration for Supabase projects.
-- Aligns with db/schema.sql while binding public.users to auth.users,
-- adding automatic profile provisioning, and enforcing Row-Level Security (RLS).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Utility Trigger: keep updated_at current on row modification
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 1. public.users (mirrors auth.users)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.users (
  id          uuid        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email       text        NOT NULL UNIQUE,
  name        text        NOT NULL,
  avatar_url  text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Auto-populate public.users when a new auth.users account is created
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.users (id, email, name, avatar_url)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(
      NEW.raw_user_meta_data ->> 'name',
      NEW.raw_user_meta_data ->> 'display_name',
      split_part(COALESCE(NEW.email, 'member'), '@', 1)
    ),
    NEW.raw_user_meta_data ->> 'avatar_url'
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- -----------------------------------------------------------------------------
-- 2. public.families
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.families (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text        NOT NULL,
  description text,
  created_by  uuid        REFERENCES public.users(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_families_created_by ON public.families(created_by);

CREATE TRIGGER trg_families_updated_at
  BEFORE UPDATE ON public.families
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- -----------------------------------------------------------------------------
-- 3. public.family_members
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.family_members (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id   uuid        NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  user_id     uuid        NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  role        text        NOT NULL CHECK (role IN ('owner', 'editor', 'viewer')),
  joined_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (family_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_family_members_family_id ON public.family_members(family_id);
CREATE INDEX IF NOT EXISTS idx_family_members_user_id   ON public.family_members(user_id);

-- -----------------------------------------------------------------------------
-- 4. public.family_invites
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.family_invites (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id   uuid        NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  email       text        NOT NULL,
  role        text        NOT NULL CHECK (role IN ('editor', 'viewer')),
  token       text        NOT NULL UNIQUE,
  invited_by  uuid        REFERENCES public.users(id) ON DELETE SET NULL,
  expires_at  timestamptz NOT NULL,
  accepted_at timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_family_invites_family_id ON public.family_invites(family_id);
CREATE INDEX IF NOT EXISTS idx_family_invites_email     ON public.family_invites(lower(email));

-- -----------------------------------------------------------------------------
-- 5. public.buds
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.buds (
  id              uuid             PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id       uuid             NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  name            text             NOT NULL,
  bio             text,
  birth_date      date,
  death_date      date,
  avatar_url      text,
  position_x      double precision NOT NULL DEFAULT 0,
  position_y      double precision NOT NULL DEFAULT 0,
  linked_user_id  uuid             REFERENCES public.users(id) ON DELETE SET NULL,
  created_by      uuid             REFERENCES public.users(id) ON DELETE SET NULL,
  created_at      timestamptz      NOT NULL DEFAULT now(),
  updated_at      timestamptz      NOT NULL DEFAULT now(),
  CONSTRAINT chk_buds_dates CHECK (
    death_date IS NULL OR birth_date IS NULL OR death_date >= birth_date
  )
);

CREATE INDEX IF NOT EXISTS idx_buds_family_id      ON public.buds(family_id);
CREATE INDEX IF NOT EXISTS idx_buds_linked_user_id ON public.buds(linked_user_id);
CREATE INDEX IF NOT EXISTS idx_buds_created_by     ON public.buds(created_by);

CREATE TRIGGER trg_buds_updated_at
  BEFORE UPDATE ON public.buds
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- -----------------------------------------------------------------------------
-- 6. public.bud_connections
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.bud_connections (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id   uuid        NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  from_bud_id uuid        NOT NULL REFERENCES public.buds(id) ON DELETE CASCADE,
  to_bud_id   uuid        NOT NULL REFERENCES public.buds(id) ON DELETE CASCADE,
  type        text        NOT NULL CHECK (type IN ('parent-child', 'spouse', 'sibling')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_bud_connections_no_self CHECK (from_bud_id <> to_bud_id),
  UNIQUE (family_id, from_bud_id, to_bud_id, type)
);

CREATE INDEX IF NOT EXISTS idx_bud_connections_family_id   ON public.bud_connections(family_id);
CREATE INDEX IF NOT EXISTS idx_bud_connections_from_bud_id ON public.bud_connections(from_bud_id);
CREATE INDEX IF NOT EXISTS idx_bud_connections_to_bud_id   ON public.bud_connections(to_bud_id);

-- -----------------------------------------------------------------------------
-- 7. public.messages_to_future
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.messages_to_future (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  bud_id          uuid        NOT NULL REFERENCES public.buds(id) ON DELETE CASCADE,
  author_id       uuid        NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title           text        NOT NULL,
  content         text        NOT NULL,
  is_public       boolean     NOT NULL DEFAULT false,
  unlock_at       timestamptz,
  is_encrypted    boolean     NOT NULL DEFAULT false,
  encryption_meta jsonb,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_messages_to_future_bud_id    ON public.messages_to_future(bud_id);
CREATE INDEX IF NOT EXISTS idx_messages_to_future_author_id ON public.messages_to_future(author_id);
CREATE INDEX IF NOT EXISTS idx_messages_to_future_unlock_at ON public.messages_to_future(unlock_at)
  WHERE unlock_at IS NOT NULL;

CREATE TRIGGER trg_messages_to_future_updated_at
  BEFORE UPDATE ON public.messages_to_future
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- -----------------------------------------------------------------------------
-- 8. public.diary_entries
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.diary_entries (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  bud_id          uuid        NOT NULL REFERENCES public.buds(id) ON DELETE CASCADE,
  author_id       uuid        NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title           text,
  content         text        NOT NULL,
  mood            text,
  is_encrypted    boolean     NOT NULL DEFAULT false,
  encryption_meta jsonb,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_diary_entries_bud_id    ON public.diary_entries(bud_id);
CREATE INDEX IF NOT EXISTS idx_diary_entries_author_id ON public.diary_entries(author_id);

CREATE TRIGGER trg_diary_entries_updated_at
  BEFORE UPDATE ON public.diary_entries
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- -----------------------------------------------------------------------------
-- 9. public.diary_access_keys
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.diary_access_keys (
  id                 uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  bud_id             uuid        NOT NULL REFERENCES public.buds(id) ON DELETE CASCADE,
  granted_to_user_id uuid        NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  granted_by_user_id uuid        NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  key_fingerprint    text        NOT NULL,
  wrapped_key        text        NOT NULL,
  expires_at         timestamptz,
  revoked_at         timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_diary_access_keys_bud_id     ON public.diary_access_keys(bud_id);
CREATE INDEX IF NOT EXISTS idx_diary_access_keys_granted_to ON public.diary_access_keys(granted_to_user_id);
CREATE INDEX IF NOT EXISTS idx_diary_access_keys_granted_by ON public.diary_access_keys(granted_by_user_id);

-- =============================================================================
-- RLS Helper Functions (SECURITY DEFINER to prevent recursive RLS checks)
-- =============================================================================

CREATE OR REPLACE FUNCTION public.is_family_member(target_family_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.family_members fm
    WHERE fm.family_id = target_family_id
      AND fm.user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.has_family_role(target_family_id uuid, allowed_roles text[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.family_members fm
    WHERE fm.family_id = target_family_id
      AND fm.user_id = auth.uid()
      AND fm.role = ANY(allowed_roles)
  );
$$;

-- =============================================================================
-- Enable Row-Level Security on All Tables
-- =============================================================================

ALTER TABLE public.users              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.families           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.family_members     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.family_invites     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.buds               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bud_connections    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages_to_future ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diary_entries      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diary_access_keys  ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- RLS Policies
-- =============================================================================

-- -----------------------------------------------------------------------------
-- users
-- -----------------------------------------------------------------------------
CREATE POLICY users_select_self_or_family_peer
  ON public.users FOR SELECT
  TO authenticated
  USING (
    id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.family_members fm_self
      JOIN public.family_members fm_peer ON fm_peer.family_id = fm_self.family_id
      WHERE fm_self.user_id = auth.uid()
        AND fm_peer.user_id = public.users.id
    )
  );

CREATE POLICY users_insert_self
  ON public.users FOR INSERT
  TO authenticated
  WITH CHECK (id = auth.uid());

CREATE POLICY users_update_self
  ON public.users FOR UPDATE
  TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- -----------------------------------------------------------------------------
-- families
-- -----------------------------------------------------------------------------
CREATE POLICY families_select_members
  ON public.families FOR SELECT
  TO authenticated
  USING (
    public.is_family_member(id)
    OR created_by = auth.uid()
  );

CREATE POLICY families_insert_authenticated
  ON public.families FOR INSERT
  TO authenticated
  WITH CHECK (created_by = auth.uid());

CREATE POLICY families_update_owners
  ON public.families FOR UPDATE
  TO authenticated
  USING (public.has_family_role(id, ARRAY['owner']))
  WITH CHECK (public.has_family_role(id, ARRAY['owner']));

CREATE POLICY families_delete_owners
  ON public.families FOR DELETE
  TO authenticated
  USING (public.has_family_role(id, ARRAY['owner']));

-- -----------------------------------------------------------------------------
-- family_members
-- -----------------------------------------------------------------------------
CREATE POLICY family_members_select_members
  ON public.family_members FOR SELECT
  TO authenticated
  USING (public.is_family_member(family_id));

CREATE POLICY family_members_insert_owner_or_creator
  ON public.family_members FOR INSERT
  TO authenticated
  WITH CHECK (
    public.has_family_role(family_id, ARRAY['owner'])
    OR (
      user_id = auth.uid()
      AND role = 'owner'
      AND EXISTS (
        SELECT 1
        FROM public.families f
        WHERE f.id = family_id
          AND f.created_by = auth.uid()
      )
    )
  );

CREATE POLICY family_members_update_owners
  ON public.family_members FOR UPDATE
  TO authenticated
  USING (public.has_family_role(family_id, ARRAY['owner']))
  WITH CHECK (public.has_family_role(family_id, ARRAY['owner']));

CREATE POLICY family_members_delete_owners_or_self
  ON public.family_members FOR DELETE
  TO authenticated
  USING (
    public.has_family_role(family_id, ARRAY['owner'])
    OR user_id = auth.uid()
  );

-- -----------------------------------------------------------------------------
-- family_invites
-- -----------------------------------------------------------------------------
CREATE POLICY family_invites_select_owner_or_invitee
  ON public.family_invites FOR SELECT
  TO authenticated
  USING (
    public.has_family_role(family_id, ARRAY['owner', 'editor'])
    OR lower(email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
  );

CREATE POLICY family_invites_insert_owners
  ON public.family_invites FOR INSERT
  TO authenticated
  WITH CHECK (
    public.has_family_role(family_id, ARRAY['owner'])
    AND invited_by = auth.uid()
  );

CREATE POLICY family_invites_update_owner_or_invitee
  ON public.family_invites FOR UPDATE
  TO authenticated
  USING (
    public.has_family_role(family_id, ARRAY['owner'])
    OR lower(email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
  )
  WITH CHECK (
    public.has_family_role(family_id, ARRAY['owner'])
    OR lower(email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
  );

CREATE POLICY family_invites_delete_owners
  ON public.family_invites FOR DELETE
  TO authenticated
  USING (public.has_family_role(family_id, ARRAY['owner']));

-- -----------------------------------------------------------------------------
-- buds
-- -----------------------------------------------------------------------------
CREATE POLICY buds_select_members
  ON public.buds FOR SELECT
  TO authenticated
  USING (public.is_family_member(family_id));

CREATE POLICY buds_insert_editors
  ON public.buds FOR INSERT
  TO authenticated
  WITH CHECK (
    public.has_family_role(family_id, ARRAY['owner', 'editor'])
    AND (created_by IS NULL OR created_by = auth.uid())
  );

CREATE POLICY buds_update_editors
  ON public.buds FOR UPDATE
  TO authenticated
  USING (public.has_family_role(family_id, ARRAY['owner', 'editor']))
  WITH CHECK (public.has_family_role(family_id, ARRAY['owner', 'editor']));

CREATE POLICY buds_delete_editors
  ON public.buds FOR DELETE
  TO authenticated
  USING (public.has_family_role(family_id, ARRAY['owner', 'editor']));

-- -----------------------------------------------------------------------------
-- bud_connections
-- -----------------------------------------------------------------------------
CREATE POLICY bud_connections_select_members
  ON public.bud_connections FOR SELECT
  TO authenticated
  USING (public.is_family_member(family_id));

CREATE POLICY bud_connections_insert_editors
  ON public.bud_connections FOR INSERT
  TO authenticated
  WITH CHECK (public.has_family_role(family_id, ARRAY['owner', 'editor']));

CREATE POLICY bud_connections_update_editors
  ON public.bud_connections FOR UPDATE
  TO authenticated
  USING (public.has_family_role(family_id, ARRAY['owner', 'editor']))
  WITH CHECK (public.has_family_role(family_id, ARRAY['owner', 'editor']));

CREATE POLICY bud_connections_delete_editors
  ON public.bud_connections FOR DELETE
  TO authenticated
  USING (public.has_family_role(family_id, ARRAY['owner', 'editor']));

-- -----------------------------------------------------------------------------
-- messages_to_future
-- -----------------------------------------------------------------------------
CREATE POLICY messages_to_future_select
  ON public.messages_to_future FOR SELECT
  TO authenticated
  USING (
    author_id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.buds b
      WHERE b.id = messages_to_future.bud_id
        AND public.is_family_member(b.family_id)
        AND (messages_to_future.unlock_at IS NULL OR messages_to_future.unlock_at <= now())
        AND (
          messages_to_future.is_public = true
          OR b.linked_user_id = auth.uid()
        )
    )
  );

CREATE POLICY messages_to_future_insert
  ON public.messages_to_future FOR INSERT
  TO authenticated
  WITH CHECK (
    author_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.buds b
      WHERE b.id = messages_to_future.bud_id
        AND public.is_family_member(b.family_id)
    )
  );

CREATE POLICY messages_to_future_update_author
  ON public.messages_to_future FOR UPDATE
  TO authenticated
  USING (author_id = auth.uid())
  WITH CHECK (author_id = auth.uid());

CREATE POLICY messages_to_future_delete_author_or_owner
  ON public.messages_to_future FOR DELETE
  TO authenticated
  USING (
    author_id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.buds b
      WHERE b.id = messages_to_future.bud_id
        AND public.has_family_role(b.family_id, ARRAY['owner'])
    )
  );

-- -----------------------------------------------------------------------------
-- diary_entries
-- -----------------------------------------------------------------------------
CREATE POLICY diary_entries_select_authorized
  ON public.diary_entries FOR SELECT
  TO authenticated
  USING (
    author_id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.buds b
      WHERE b.id = diary_entries.bud_id
        AND b.linked_user_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1
      FROM public.diary_access_keys dak
      WHERE dak.bud_id = diary_entries.bud_id
        AND dak.granted_to_user_id = auth.uid()
        AND dak.revoked_at IS NULL
        AND (dak.expires_at IS NULL OR dak.expires_at > now())
    )
  );

CREATE POLICY diary_entries_insert_author
  ON public.diary_entries FOR INSERT
  TO authenticated
  WITH CHECK (
    author_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.buds b
      WHERE b.id = diary_entries.bud_id
        AND public.is_family_member(b.family_id)
    )
  );

CREATE POLICY diary_entries_update_author
  ON public.diary_entries FOR UPDATE
  TO authenticated
  USING (author_id = auth.uid())
  WITH CHECK (author_id = auth.uid());

CREATE POLICY diary_entries_delete_author
  ON public.diary_entries FOR DELETE
  TO authenticated
  USING (author_id = auth.uid());

-- -----------------------------------------------------------------------------
-- diary_access_keys
-- -----------------------------------------------------------------------------
CREATE POLICY diary_access_keys_select_participants
  ON public.diary_access_keys FOR SELECT
  TO authenticated
  USING (
    granted_to_user_id = auth.uid()
    OR granted_by_user_id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.buds b
      WHERE b.id = diary_access_keys.bud_id
        AND (
          b.linked_user_id = auth.uid()
          OR public.has_family_role(b.family_id, ARRAY['owner'])
        )
    )
  );

CREATE POLICY diary_access_keys_insert_granter
  ON public.diary_access_keys FOR INSERT
  TO authenticated
  WITH CHECK (
    granted_by_user_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.buds b
      WHERE b.id = diary_access_keys.bud_id
        AND (
          b.linked_user_id = auth.uid()
          OR public.has_family_role(b.family_id, ARRAY['owner'])
        )
    )
  );

CREATE POLICY diary_access_keys_update_granter
  ON public.diary_access_keys FOR UPDATE
  TO authenticated
  USING (
    granted_by_user_id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.buds b
      WHERE b.id = diary_access_keys.bud_id
        AND public.has_family_role(b.family_id, ARRAY['owner'])
    )
  )
  WITH CHECK (
    granted_by_user_id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.buds b
      WHERE b.id = diary_access_keys.bud_id
        AND public.has_family_role(b.family_id, ARRAY['owner'])
    )
  );

CREATE POLICY diary_access_keys_delete_granter
  ON public.diary_access_keys FOR DELETE
  TO authenticated
  USING (
    granted_by_user_id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.buds b
      WHERE b.id = diary_access_keys.bud_id
        AND public.has_family_role(b.family_id, ARRAY['owner'])
    )
  );
