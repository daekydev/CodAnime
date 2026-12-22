-- CodAnime Worker: cihazlar arası şifreli aktarım kutusu.
-- Worker ilk istekte tabloyu kendisi de oluşturur; yine de elle kurmak istersen:
CREATE TABLE IF NOT EXISTS transfers (
  id TEXT PRIMARY KEY,
  payload TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_transfers_expires ON transfers (expires_at);
