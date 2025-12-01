CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS repo_files (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  original_name TEXT NOT NULL,
  mime          TEXT NOT NULL,
  size_bytes    BIGINT NOT NULL,
  chunks        INT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS repo_chunks (
  id          BIGSERIAL PRIMARY KEY,
  file_id     UUID NOT NULL REFERENCES repo_files(id) ON DELETE CASCADE,
  chunk_idx   INT NOT NULL,
  text        TEXT NOT NULL,
  embedding   VECTOR(1536) NOT NULL
);
CREATE INDEX IF NOT EXISTS repo_chunks_file_idx ON repo_chunks(file_id);
CREATE INDEX IF NOT EXISTS repo_chunks_vec_idx  ON repo_chunks USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);

CREATE TABLE IF NOT EXISTS chat_sessions (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title        TEXT,
  model        TEXT NOT NULL DEFAULT 'gpt-5-mini',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id           BIGSERIAL PRIMARY KEY,
  session_id   UUID NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
  role         TEXT NOT NULL CHECK (role IN ('system','user','assistant')),
  content      TEXT NOT NULL,
  used_repo    BOOLEAN NOT NULL DEFAULT false,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS chat_messages_session_idx ON chat_messages(session_id, created_at);
