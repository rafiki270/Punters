/**
 * Schema history. Append a new entry to change the schema; never edit one that
 * has shipped. Every row belongs to a venue, so one database can hold one
 * venue (self-hosted) or many (hosted).
 */
export const MIGRATIONS: string[] = [
  `
  CREATE TABLE venue (
    id TEXT PRIMARY KEY,
    -- Hosted only: the identity provider's organisation and team this venue is.
    org_ref TEXT,
    team_ref TEXT,
    name TEXT NOT NULL DEFAULT '',
    kind TEXT NOT NULL DEFAULT 'other',
    currency TEXT NOT NULL DEFAULT 'GBP',
    locale TEXT NOT NULL DEFAULT 'en-GB',
    look TEXT NOT NULL,
    ready INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE section (
    id TEXT PRIMARY KEY,
    venue_id TEXT NOT NULL REFERENCES venue(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    kind TEXT NOT NULL,
    position INTEGER NOT NULL,
    price_labels TEXT NOT NULL DEFAULT '[]',
    default_prices TEXT NOT NULL DEFAULT '{}',
    sold_out TEXT NOT NULL DEFAULT 'strike',
    taps INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE item (
    id TEXT PRIMARY KEY,
    venue_id TEXT NOT NULL REFERENCES venue(id) ON DELETE CASCADE,
    section_id TEXT NOT NULL REFERENCES section(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    maker TEXT NOT NULL DEFAULT '',
    style TEXT NOT NULL DEFAULT '',
    abv REAL,
    origin TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    prices TEXT NOT NULL DEFAULT '{}',
    image_id TEXT,
    tags TEXT NOT NULL DEFAULT '[]',
    color TEXT,
    tap INTEGER,
    status TEXT NOT NULL DEFAULT 'on',
    position INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX item_section ON item(section_id);
  -- What happened to an item and when: put on a tap, taken off, sold out.
  CREATE TABLE item_event (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    venue_id TEXT NOT NULL REFERENCES venue(id) ON DELETE CASCADE,
    section_id TEXT NOT NULL,
    item_id TEXT NOT NULL,
    item_name TEXT NOT NULL,
    type TEXT NOT NULL,
    tap INTEGER,
    at INTEGER NOT NULL
  );
  CREATE INDEX item_event_venue ON item_event(venue_id, at);
  CREATE TABLE media (
    id TEXT PRIMARY KEY,
    venue_id TEXT NOT NULL REFERENCES venue(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    name TEXT NOT NULL,
    width INTEGER NOT NULL,
    height INTEGER NOT NULL,
    bytes INTEGER NOT NULL,
    duration_sec REAL,
    source TEXT NOT NULL DEFAULT 'upload',
    parent_id TEXT,
    color TEXT,
    meta TEXT NOT NULL DEFAULT '{}',
    variants TEXT NOT NULL DEFAULT '[]',
    created_at INTEGER NOT NULL
  );
  CREATE TABLE playlist (
    id TEXT PRIMARY KEY,
    venue_id TEXT NOT NULL REFERENCES venue(id) ON DELETE CASCADE,
    mode TEXT NOT NULL DEFAULT 'mirror',
    epoch_ms INTEGER NOT NULL,
    paused_at_ms INTEGER
  );
  CREATE TABLE slide (
    id TEXT PRIMARY KEY,
    venue_id TEXT NOT NULL REFERENCES venue(id) ON DELETE CASCADE,
    playlist_id TEXT NOT NULL REFERENCES playlist(id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    layout TEXT NOT NULL,
    config TEXT NOT NULL DEFAULT '{}',
    duration_sec INTEGER NOT NULL DEFAULT 20,
    enabled INTEGER NOT NULL DEFAULT 1,
    -- Temporary slides (a customer photo for the evening) carry these.
    until TEXT,
    expires_at INTEGER,
    solo INTEGER NOT NULL DEFAULT 0
  );
  -- A TV (one browser window on one display). It keeps its key for good, in a
  -- cookie, and shows its code until it is paired to a screen.
  CREATE TABLE device (
    id TEXT PRIMARY KEY,
    key TEXT NOT NULL UNIQUE,
    code TEXT NOT NULL,
    hardware TEXT NOT NULL DEFAULT '',
    output INTEGER NOT NULL DEFAULT 1,
    width INTEGER NOT NULL DEFAULT 1920,
    height INTEGER NOT NULL DEFAULT 1080,
    last_seen_at INTEGER,
    created_at INTEGER NOT NULL
  );
  -- A place on the wall. It exists with or without a TV, so a wall can be
  -- planned first and TVs paired to it later.
  CREATE TABLE screen (
    id TEXT PRIMARY KEY,
    venue_id TEXT NOT NULL REFERENCES venue(id) ON DELETE CASCADE,
    device_id TEXT UNIQUE REFERENCES device(id) ON DELETE SET NULL,
    name TEXT NOT NULL DEFAULT '',
    position INTEGER NOT NULL DEFAULT 0,
    width INTEGER NOT NULL DEFAULT 1920,
    height INTEGER NOT NULL DEFAULT 1080,
    rotation INTEGER NOT NULL DEFAULT 0,
    -- What the screen shows, and the slides that are its own. They differ only
    -- while it is showing another screen's slides.
    playlist_id TEXT REFERENCES playlist(id) ON DELETE SET NULL,
    own_playlist_id TEXT REFERENCES playlist(id) ON DELETE SET NULL,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE job (
    id TEXT PRIMARY KEY,
    venue_id TEXT NOT NULL REFERENCES venue(id) ON DELETE CASCADE,
    type TEXT NOT NULL,
    status TEXT NOT NULL,
    media_id TEXT,
    item_id TEXT,
    result_media_id TEXT,
    error TEXT,
    created_at INTEGER NOT NULL
  );
  -- Access tokens for agents (MCP) and scripts. Only the hash is stored.
  CREATE TABLE token (
    id TEXT PRIMARY KEY,
    venue_id TEXT NOT NULL REFERENCES venue(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    hash TEXT NOT NULL UNIQUE,
    created_at INTEGER NOT NULL,
    last_used_at INTEGER
  );
  CREATE TABLE setting (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  `,
  `ALTER TABLE item ADD COLUMN badge_id TEXT REFERENCES media(id) ON DELETE SET NULL;
   ALTER TABLE item ADD COLUMN badge_size INTEGER NOT NULL DEFAULT 56;
   ALTER TABLE item ADD COLUMN serving_names TEXT NOT NULL DEFAULT '{}';
   ALTER TABLE section ADD COLUMN serving_names TEXT NOT NULL DEFAULT '{}';
   UPDATE section SET price_labels = '["Half","Pint"]'
     WHERE kind = 'tap' AND json(price_labels) = '["Pint","Half"]';`,
  `CREATE TABLE media_chunk (
    venue_id TEXT NOT NULL REFERENCES venue(id) ON DELETE CASCADE,
    media_id TEXT NOT NULL REFERENCES media(id) ON DELETE CASCADE,
    filename TEXT NOT NULL,
    seq INTEGER NOT NULL,
    bytes BLOB NOT NULL,
    PRIMARY KEY (venue_id, media_id, filename, seq)
  ) WITHOUT ROWID;`,
]
