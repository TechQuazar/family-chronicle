-- =============================================================================
-- Buds (Family Chronicle) — Provider-Agnostic PostgreSQL 15+ Schema
-- =============================================================================
-- Zero vendor-specific extensions or auth dependencies.
-- Uses built-in gen_random_uuid() (native in PostgreSQL 13+).
-- Runs cleanly on:
--   - Local PostgreSQL 15+
--   - Supabase Postgres
--   - AWS RDS / Aurora PostgreSQL
--   - Azure Database for PostgreSQL
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Utility Trigger: keep updated_at current on row modification
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- -----------------------------------------------------------------------------
-- 1. users
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  email       text        NOT NULL UNIQUE,
  name        text        NOT NULL,
  avatar_url  text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- -----------------------------------------------------------------------------
-- 2. families
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS families (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text        NOT NULL,
  description text,
  created_by  uuid        REFERENCES users(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_families_created_by ON families(created_by);

CREATE TRIGGER trg_families_updated_at
  BEFORE UPDATE ON families
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- -----------------------------------------------------------------------------
-- 3. family_members
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS family_members (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id   uuid        NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  user_id     uuid        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role        text        NOT NULL CHECK (role IN ('owner', 'editor', 'viewer')),
  joined_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (family_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_family_members_family_id ON family_members(family_id);
CREATE INDEX IF NOT EXISTS idx_family_members_user_id   ON family_members(user_id);

-- -----------------------------------------------------------------------------
-- 4. family_invites
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS family_invites (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id   uuid        NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  email       text        NOT NULL,
  role        text        NOT NULL CHECK (role IN ('editor', 'viewer')),
  token       text        NOT NULL UNIQUE,
  invited_by  uuid        REFERENCES users(id) ON DELETE SET NULL,
  expires_at  timestamptz NOT NULL,
  accepted_at timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_family_invites_family_id ON family_invites(family_id);
CREATE INDEX IF NOT EXISTS idx_family_invites_email     ON family_invites(lower(email));

-- -----------------------------------------------------------------------------
-- 5. buds (family tree nodes)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS buds (
  id              uuid             PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id       uuid             NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  name            text             NOT NULL,
  bio             text,
  birth_date      date,
  death_date      date,
  avatar_url      text,
  position_x      double precision NOT NULL DEFAULT 0,
  position_y      double precision NOT NULL DEFAULT 0,
  linked_user_id  uuid             REFERENCES users(id) ON DELETE SET NULL,
  created_by      uuid             REFERENCES users(id) ON DELETE SET NULL,
  created_at      timestamptz      NOT NULL DEFAULT now(),
  updated_at      timestamptz      NOT NULL DEFAULT now(),
  CONSTRAINT chk_buds_dates CHECK (
    death_date IS NULL OR birth_date IS NULL OR death_date >= birth_date
  )
);

CREATE INDEX IF NOT EXISTS idx_buds_family_id      ON buds(family_id);
CREATE INDEX IF NOT EXISTS idx_buds_linked_user_id ON buds(linked_user_id);
CREATE INDEX IF NOT EXISTS idx_buds_created_by     ON buds(created_by);

CREATE TRIGGER trg_buds_updated_at
  BEFORE UPDATE ON buds
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- -----------------------------------------------------------------------------
-- 6. bud_connections (edges between buds)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS bud_connections (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id   uuid        NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  from_bud_id uuid        NOT NULL REFERENCES buds(id) ON DELETE CASCADE,
  to_bud_id   uuid        NOT NULL REFERENCES buds(id) ON DELETE CASCADE,
  type        text        NOT NULL CHECK (type IN ('parent-child', 'spouse', 'sibling')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_bud_connections_no_self CHECK (from_bud_id <> to_bud_id),
  UNIQUE (family_id, from_bud_id, to_bud_id, type)
);

CREATE INDEX IF NOT EXISTS idx_bud_connections_family_id   ON bud_connections(family_id);
CREATE INDEX IF NOT EXISTS idx_bud_connections_from_bud_id ON bud_connections(from_bud_id);
CREATE INDEX IF NOT EXISTS idx_bud_connections_to_bud_id   ON bud_connections(to_bud_id);

-- -----------------------------------------------------------------------------
-- 7. messages_to_future (time-capsule letters per bud)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS messages_to_future (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  bud_id          uuid        NOT NULL REFERENCES buds(id) ON DELETE CASCADE,
  author_id       uuid        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title           text        NOT NULL,
  content         text        NOT NULL,
  is_public       boolean     NOT NULL DEFAULT false,
  unlock_at       timestamptz,
  is_encrypted    boolean     NOT NULL DEFAULT false,
  encryption_meta jsonb,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_messages_to_future_bud_id    ON messages_to_future(bud_id);
CREATE INDEX IF NOT EXISTS idx_messages_to_future_author_id ON messages_to_future(author_id);
CREATE INDEX IF NOT EXISTS idx_messages_to_future_unlock_at ON messages_to_future(unlock_at)
  WHERE unlock_at IS NOT NULL;

CREATE TRIGGER trg_messages_to_future_updated_at
  BEFORE UPDATE ON messages_to_future
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- -----------------------------------------------------------------------------
-- 8. diary_entries (private / heirloom reflections per bud)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS diary_entries (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  bud_id          uuid        NOT NULL REFERENCES buds(id) ON DELETE CASCADE,
  author_id       uuid        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title           text,
  content         text        NOT NULL,
  mood            text,
  is_encrypted    boolean     NOT NULL DEFAULT false,
  encryption_meta jsonb,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_diary_entries_bud_id    ON diary_entries(bud_id);
CREATE INDEX IF NOT EXISTS idx_diary_entries_author_id ON diary_entries(author_id);

CREATE TRIGGER trg_diary_entries_updated_at
  BEFORE UPDATE ON diary_entries
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- -----------------------------------------------------------------------------
-- 9. diary_access_keys (delegated diary decryption grants)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS diary_access_keys (
  id                 uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  bud_id             uuid        NOT NULL REFERENCES buds(id) ON DELETE CASCADE,
  granted_to_user_id uuid        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  granted_by_user_id uuid        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key_fingerprint    text        NOT NULL,
  wrapped_key        text        NOT NULL,
  expires_at         timestamptz,
  revoked_at         timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_diary_access_keys_bud_id     ON diary_access_keys(bud_id);
CREATE INDEX IF NOT EXISTS idx_diary_access_keys_granted_to ON diary_access_keys(granted_to_user_id);
CREATE INDEX IF NOT EXISTS idx_diary_access_keys_granted_by ON diary_access_keys(granted_by_user_id);
