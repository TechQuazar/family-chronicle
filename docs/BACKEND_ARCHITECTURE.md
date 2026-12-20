# Backend Architecture Guide

Buds (Family Chronicle) isolates all persistence and authentication behind a `BackendAdapter` interface so React UI code never imports a cloud SDK directly.

- Provider-agnostic schema: [db/schema.sql](../db/schema.sql) (PostgreSQL 15+)
- Supabase RLS migration: [supabase/migrations/0001_initial_schema.sql](../supabase/migrations/0001_initial_schema.sql)
- Environment template: [.env.example](../.env.example)

---

## 1. Entity-Relationship Diagram

```text
+------------------+          +--------------------+          +------------------+
|      users       |1        *|   family_members   |*        1|     families     |
+------------------+----------+--------------------+----------+------------------+
| PK id            |          | PK id              |          | PK id            |
| UQ email         |          | FK family_id       |          |    name          |
|    name          |          | FK user_id         |          |    description   |
|    avatar_url    |          |    role            |          | FK created_by    |
|    created_at    |          |    joined_at       |          |    created_at    |
|    updated_at    |          | UQ(family_id,      |          |    updated_at    |
+------------------+          |    user_id)        |          +------------------+
   |      |      |            +--------------------+             |      |      |
   |      |      |                                               |      |      |
   |      |      +--------------------+                          |      |      +------------------+
   |      |                           |                          |      |                         |
   |      |                    +------v-----------+       +------v------+---+         +-----------v-------+
   |      |                    |  family_invites  |       |       buds      |         |  bud_connections  |
   |      |                    +------------------+       +-----------------+         +-------------------+
   |      |                    | PK id            |       | PK id           |         | PK id             |
   |      |                    | FK family_id     |       | FK family_id    |         | FK family_id      |
   |      |                    |    email         |       |    name, bio    |         | FK from_bud_id    |
   |      |                    |    role          |       |    birth_date   |<--------+ FK to_bud_id      |
   |      |                    | UQ token         |       |    death_date   |         |    type           |
   |      |                    | FK invited_by    |       |    position_x/y |         |    created_at     |
   |      |                    |    expires_at    |       | FK linked_user  |         | UQ(fam,from,      |
   |      |                    |    accepted_at   |       | FK created_by   |         |    to,type)       |
   |      |                    +------------------+       +-----------------+         +-------------------+
   |      |                                                 |      |      |
   |      +------------------------------+                  |      |      +----------------------+
   |                                     |                  |      |                             |
   |                        +------------v-------+  +-------v------v------+           +----------v----------+
   +----------------------->| messages_to_future |  |    diary_entries    |           |  diary_access_keys  |
   |                        +--------------------+  +---------------------+           +---------------------+
   |                        | PK id              |  | PK id               |           | PK id               |
   |                        | FK bud_id          |  | FK bud_id           |           | FK bud_id           |
   +----------------------->| FK author_id       |  | FK author_id        |           | FK granted_to_user  |
                            |    title, content  |  |    title, content   |           | FK granted_by_user  |
                            |    is_public       |  |    mood             |           |    key_fingerprint  |
                            |    unlock_at       |  |    is_encrypted     |           |    wrapped_key      |
                            |    is_encrypted    |  |    encryption_meta  |           |    expires_at       |
                            |    encryption_meta |  |    created/updated  |           |    revoked_at       |
                            +--------------------+  +---------------------+           +---------------------+
```

---

## 2. Adapter Boundary Diagram

```text
+---------------------------------------------------------------+
|                React UI (pages, components, hooks)            |
+------------------------------+--------------------------------+
                               | uses
                               v
+---------------------------------------------------------------+
|        src/adapters/types.ts  (BackendAdapter contract)       |
|  auth | users | families | buds | connections | messages |    |
|  diary                                                        |
+------------------------------+--------------------------------+
                               | selected by src/adapters/index.ts
                               | via VITE_BACKEND_ADAPTER
          +--------------------+--------------------+
          |                    |                    |
          v                    v                    v
+-------------------+ +------------------+ +--------------------+
|  localAdapter     | | supabaseAdapter  | | restApiAdapter     |
|  (localStorage)   | | (planned/next)   | | (future AWS/Azure) |
+-------------------+ +------------------+ +--------------------+
| Offline browser   | | Supabase Auth    | | Cognito / Entra ID |
| mock auth & state | | PostgREST + RLS  | | API GW / Functions |
|                   | | Realtime         | | RDS / Azure PG     |
+-------------------+ +------------------+ +--------------------+
```

---

## 3. How `local` vs `supabase` Works Today

| Layer | `VITE_BACKEND_ADAPTER=local` | `VITE_BACKEND_ADAPTER=supabase` |
|---|---|---|
| **Factory** | `src/adapters/index.ts` returns `localAdapter` | Currently falls back to `localAdapter` until `supabaseAdapter` is implemented |
| **Auth** | Mock session stored in browser `localStorage` | Supabase Auth (`auth.users`) synced to `public.users` via `handle_new_user()` trigger |
| **Database** | Serialized JSON in `localStorage` | PostgreSQL 15+ schema in `supabase/migrations/0001_initial_schema.sql` |
| **Authorization** | Client-side mock checks | Enforced in Postgres via Row-Level Security (RLS) + `is_family_member()` / `has_family_role()` |
| **Encryption ready** | Plaintext strings | `is_encrypted` + `encryption_meta` JSONB columns and `diary_access_keys` table ready for Phase 2 E2EE |

> **Mapping note:** The TypeScript domain models in `src/types/models.ts` use camelCase (`displayName`, `familyId`, `createdAt`, `position: { x, y }`). Each adapter translates between camelCase domain objects and snake_case SQL columns (`name`, `family_id`, `created_at`, `position_x` / `position_y`).

---

## 4. 3-Step Migration Blueprint: AWS or Azure (Zero UI Changes)

Because `db/schema.sql` has zero vendor-specific dependencies and all UI calls go through `BackendAdapter`, moving off Supabase later requires no changes to React components or pages.

### Step 1: Provision Managed Postgres & Apply `db/schema.sql`
- **AWS:** Create an Amazon RDS or Aurora PostgreSQL 15+ instance inside a private VPC subnet.
- **Azure:** Create an Azure Database for PostgreSQL Flexible Server (PostgreSQL 15+).
- Run `psql "$DATABASE_URL" -f db/schema.sql` (and migrate existing data with `pg_dump` / `pg_restore` from Supabase Postgres).

### Step 2: Deploy Auth + Stateless API Layer
- **AWS:** Amazon Cognito (OIDC/JWT auth) + API Gateway + Lambda (Node/TypeScript or Go) reading from RDS using the caller's verified JWT `sub` claim to enforce the same membership/role rules defined in the RLS policies.
- **Azure:** Microsoft Entra ID (OIDC/JWT auth) + Azure Functions / Container Apps reading from Azure Postgres with the same authorization checks.
- On user sign-in/first request, upsert `(id, email, name, avatar_url)` into `users`.

### Step 3: Implement & Select the REST Adapter
- Add `src/adapters/rest/index.ts` implementing `BackendAdapter` against `import.meta.env.VITE_API_BASE_URL` (passing the Cognito/Entra bearer token).
- Register it in `src/adapters/index.ts`.
- Switch `.env` from `VITE_BACKEND_ADAPTER=supabase` to the new adapter and set `VITE_API_BASE_URL`.
