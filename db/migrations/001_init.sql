-- Shield initial schema (PRD §10.4 + design/media-pipelines.md). Video + image in v1.
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE users (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email           text NOT NULL UNIQUE,
  name            text NOT NULL DEFAULT '',
  google_sub      text UNIQUE,
  workspace_mode  text CHECK (workspace_mode IN ('creator','course','catalog')),
  experience      text NOT NULL DEFAULT 'guided' CHECK (experience IN ('guided','pro')),
  scan_frequency  text NOT NULL DEFAULT 'daily' CHECK (scan_frequency IN ('off','daily','weekly')),
  lens_enabled    boolean NOT NULL DEFAULT false,
  llm_enabled     boolean NOT NULL DEFAULT true,
  density         text NOT NULL DEFAULT 'comfortable' CHECK (density IN ('comfortable','compact')),
  youtube_channel jsonb,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
  id          text PRIMARY KEY,               -- sha256 of the cookie token; raw token never stored
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at  timestamptz NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user ON sessions(user_id);

CREATE TABLE collections (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id   uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       text NOT NULL CHECK (kind IN ('course','series')),
  title      text NOT NULL,
  aliases    text[] NOT NULL DEFAULT '{}',
  year       int,
  language   text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX collections_owner ON collections(owner_id);

CREATE TABLE assets (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  collection_id uuid REFERENCES collections(id) ON DELETE SET NULL,
  position      int,
  kind          text NOT NULL CHECK (kind IN ('video','image')),
  title         text NOT NULL,
  aliases       text[] NOT NULL DEFAULT '{}',
  year          int,
  language      text,
  storage_key   text,
  mime          text,
  size_bytes    bigint,
  duration_s    real,
  ownership     text NOT NULL DEFAULT 'declared' CHECK (ownership IN ('declared','verified')),
  fp_status     text NOT NULL DEFAULT 'pending' CHECK (fp_status IN ('pending','processing','ready','failed')),
  fp_chunks     int NOT NULL DEFAULT 0,
  fp_chunks_done int NOT NULL DEFAULT 0,
  fp_error      text,
  fp_hash       text,
  last_scan_at  timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX assets_owner ON assets(owner_id);
CREATE INDEX assets_collection ON assets(collection_id);

CREATE TABLE asset_frames (
  asset_id  uuid NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  pos       int NOT NULL,                     -- ms for video, 0/1 (mirror) for image
  embedding vector(512) NOT NULL,
  PRIMARY KEY (asset_id, pos)
);
CREATE INDEX asset_frames_hnsw ON asset_frames USING hnsw (embedding vector_cosine_ops);

CREATE TABLE search_terms (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  asset_id      uuid REFERENCES assets(id) ON DELETE CASCADE,
  collection_id uuid REFERENCES collections(id) ON DELETE CASCADE,
  term          text NOT NULL,
  source        text NOT NULL CHECK (source IN ('user','llm','tag')),
  approved      boolean NOT NULL DEFAULT true,
  CHECK ((asset_id IS NULL) <> (collection_id IS NULL))
);
CREATE INDEX search_terms_asset ON search_terms(asset_id);
CREATE INDEX search_terms_collection ON search_terms(collection_id);

CREATE TABLE scans (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  trigger     text NOT NULL CHECK (trigger IN ('manual','schedule')),
  status      text NOT NULL DEFAULT 'running' CHECK (status IN ('running','done','failed')),
  counts      jsonb NOT NULL DEFAULT '{}',     -- {source: {queried, candidates, matches}}
  errors      jsonb NOT NULL DEFAULT '{}',     -- {source: message}
  pending     int NOT NULL DEFAULT 0,          -- outstanding jobs; scan is done at 0
  spend       jsonb NOT NULL DEFAULT '{}',
  started_at  timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);
CREATE INDEX scans_owner ON scans(owner_id, started_at DESC);

-- Public content, shared across owners (no owner_id by design).
CREATE TABLE candidates (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  url         text NOT NULL,
  url_hash    text NOT NULL UNIQUE,
  platform    text NOT NULL,
  page_title  text,
  page_text   text,
  media       jsonb NOT NULL DEFAULT '[]',
  fp_status   text NOT NULL DEFAULT 'pending' CHECK (fp_status IN ('pending','ready','failed','no_media')),
  fp_error    text,
  fetched_at  timestamptz
);

CREATE TABLE candidate_frames (
  candidate_id uuid NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
  media_url    text NOT NULL,                   -- which sampled media this frame came from
  media_kind   text NOT NULL CHECK (media_kind IN ('video','image')),
  pos          int NOT NULL,                    -- ms into the video sample; 0 for images
  tile         smallint NOT NULL DEFAULT -1,    -- -1 full image, 0..3 = 2x2 tiles
  embedding    vector(512) NOT NULL,
  PRIMARY KEY (candidate_id, media_url, pos, tile)
);
CREATE INDEX candidate_frames_hnsw ON candidate_frames USING hnsw (embedding vector_cosine_ops);

CREATE TABLE matches (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  asset_id     uuid NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  candidate_id uuid NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
  scan_id      uuid REFERENCES scans(id) ON DELETE SET NULL,
  source       text NOT NULL,
  evidence     text NOT NULL CHECK (evidence IN ('L1','L2','L3')),
  scores       jsonb NOT NULL DEFAULT '{}',
  context      jsonb,
  status       text NOT NULL DEFAULT 'new' CHECK (status IN ('new','confirmed','dismissed','actioned','removed')),
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (asset_id, candidate_id)
);
CREATE INDEX matches_owner ON matches(owner_id, status, created_at DESC);

CREATE TABLE cases (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number      serial UNIQUE,
  owner_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  match_ids   uuid[] NOT NULL,
  url         text NOT NULL,
  route       jsonb NOT NULL,
  notice_text text NOT NULL,                   -- identity fields stay as placeholders; filled in the browser
  status      text NOT NULL DEFAULT 'sent' CHECK (status IN ('sent','removed','still_live','reappeared')),
  sent_at     timestamptz NOT NULL DEFAULT now(),
  checked_at  timestamptz,
  events      jsonb NOT NULL DEFAULT '[]'      -- timeline [{at, kind, detail}]
);
CREATE INDEX cases_owner ON cases(owner_id, sent_at DESC);

CREATE TABLE allowlist (
  id       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind     text NOT NULL CHECK (kind IN ('domain','channel','url')),
  value    text NOT NULL,
  reason   text,
  UNIQUE (owner_id, kind, value)
);

CREATE TABLE jobs (
  id         bigserial PRIMARY KEY,
  kind       text NOT NULL,
  payload    jsonb NOT NULL,
  dedupe_key text UNIQUE,
  run_at     timestamptz NOT NULL DEFAULT now(),
  attempts   int NOT NULL DEFAULT 0,
  locked_by  text,
  locked_at  timestamptz,
  status     text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','done','failed')),
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX jobs_claim ON jobs(run_at) WHERE status = 'queued';

-- Per-owner daily budgets and rate limits: one counter row per (owner, key, day).
CREATE TABLE usage_counters (
  owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key      text NOT NULL,
  day      date NOT NULL DEFAULT current_date,
  count    int NOT NULL DEFAULT 0,
  PRIMARY KEY (owner_id, key, day)
);

-- Audit log of notices marked sent (PRD §10.5).
CREATE TABLE audit_log (
  id       bigserial PRIMARY KEY,
  owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action   text NOT NULL,
  detail   jsonb NOT NULL DEFAULT '{}',
  at       timestamptz NOT NULL DEFAULT now()
);
