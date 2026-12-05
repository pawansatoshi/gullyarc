-- GullyArc schema v1. Every competitive, financial or reward-related table is partitioned by chain_id
-- (part of the primary key and every foreign key). chain_id = 0 is reserved for global, chain-neutral settings.

CREATE TABLE IF NOT EXISTS schema_migrations (
  version integer PRIMARY KEY,
  name text NOT NULL,
  applied_at timestamptz NOT NULL DEFAULT now()
);

-- chain-neutral, non-financial profile (spec section 3: shared profile and preferences)
CREATE TABLE profiles (
  address text PRIMARY KEY CHECK (address = lower(address) AND address ~ '^0x[0-9a-f]{40}$'),
  username text UNIQUE CHECK (username IS NULL OR username ~ '^[A-Za-z0-9_]{3,20}$'),
  avatar text CHECK (avatar IS NULL OR avatar ~ '^[a-z0-9-]{1,24}$'),
  country text CHECK (country IS NULL OR country ~ '^[A-Z]{2}$'),
  state text CHECK (state IS NULL OR char_length(state) <= 40),
  district text CHECK (district IS NULL OR char_length(district) <= 40),
  community text CHECK (community IS NULL OR char_length(community) <= 40),
  lang text CHECK (lang IS NULL OR char_length(lang) <= 12),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE auth_nonces (
  chain_id bigint NOT NULL,
  nonce text NOT NULL,
  address text NOT NULL,
  message text NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  PRIMARY KEY (chain_id, nonce)
);

CREATE TABLE tournaments (
  chain_id bigint NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  slug text NOT NULL,
  title text NOT NULL,
  game text NOT NULL,
  difficulty text NOT NULL CHECK (difficulty IN ('easy','medium','hard')),
  seed bigint NOT NULL,
  rules_version text NOT NULL,
  kind text NOT NULL DEFAULT 'tournament' CHECK (kind IN ('daily','weekly','monthly','seasonal','tournament','room')),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','cancelled','finalized')),
  max_attempts integer NOT NULL DEFAULT 3 CHECK (max_attempts BETWEEN 1 AND 10),
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  finalized_at timestamptz,
  results_hash text,
  PRIMARY KEY (chain_id, id),
  UNIQUE (chain_id, slug),
  CHECK (starts_at < ends_at)
);

CREATE TABLE challenges (
  chain_id bigint NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  address text NOT NULL,
  game text NOT NULL,
  difficulty text NOT NULL CHECK (difficulty IN ('easy','medium','hard')),
  seed bigint NOT NULL,
  rules_version text NOT NULL,
  tournament_id uuid,
  issued_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  PRIMARY KEY (chain_id, id),
  FOREIGN KEY (chain_id, tournament_id) REFERENCES tournaments (chain_id, id)
);
CREATE INDEX challenges_addr ON challenges (chain_id, address, issued_at DESC);

CREATE TABLE matches (
  chain_id bigint NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  challenge_id uuid NOT NULL,
  address text NOT NULL,
  game text NOT NULL,
  difficulty text NOT NULL,
  rules_version text NOT NULL,
  seed bigint NOT NULL,
  inputs jsonb NOT NULL,
  score integer NOT NULL CHECK (score >= 0),
  accuracy integer NOT NULL CHECK (accuracy BETWEEN 0 AND 100),
  replay_hash text NOT NULL,
  status text NOT NULL CHECK (status IN ('verified','rejected')),
  reject_reason text,
  tournament_id uuid,
  duration_ms integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (chain_id, id),
  UNIQUE (chain_id, challenge_id),
  FOREIGN KEY (chain_id, challenge_id) REFERENCES challenges (chain_id, id),
  FOREIGN KEY (chain_id, tournament_id) REFERENCES tournaments (chain_id, id)
);
CREATE INDEX matches_board ON matches (chain_id, game, difficulty, status, score DESC, accuracy DESC, created_at);
CREATE INDEX matches_addr ON matches (chain_id, address, created_at DESC);
CREATE INDEX matches_tournament ON matches (chain_id, tournament_id, status, score DESC, accuracy DESC, created_at);

CREATE TABLE tournament_entries (
  chain_id bigint NOT NULL,
  tournament_id uuid NOT NULL,
  address text NOT NULL,
  registered_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (chain_id, tournament_id, address),
  FOREIGN KEY (chain_id, tournament_id) REFERENCES tournaments (chain_id, id)
);

CREATE TABLE tournament_results (
  chain_id bigint NOT NULL,
  tournament_id uuid NOT NULL,
  rank integer NOT NULL CHECK (rank >= 1),
  address text NOT NULL,
  match_id uuid NOT NULL,
  score integer NOT NULL,
  accuracy integer NOT NULL,
  PRIMARY KEY (chain_id, tournament_id, rank),
  UNIQUE (chain_id, tournament_id, address),
  FOREIGN KEY (chain_id, tournament_id) REFERENCES tournaments (chain_id, id),
  FOREIGN KEY (chain_id, match_id) REFERENCES matches (chain_id, id)
);

CREATE TABLE campaigns (
  chain_id bigint NOT NULL,
  id text NOT NULL CHECK (id ~ '^0x[0-9a-f]{64}$'),
  tournament_id uuid,
  title text NOT NULL,
  budget bigint NOT NULL CHECK (budget > 0),
  claim_deadline timestamptz NOT NULL,
  split jsonb NOT NULL DEFAULT '[]'::jsonb,
  onchain_tx text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (chain_id, id),
  FOREIGN KEY (chain_id, tournament_id) REFERENCES tournaments (chain_id, id)
);

CREATE TABLE allocations (
  chain_id bigint NOT NULL,
  campaign_id text NOT NULL,
  address text NOT NULL,
  rank integer NOT NULL,
  amount bigint NOT NULL CHECK (amount > 0),
  nonce bigint NOT NULL,
  expiry bigint NOT NULL,
  signature text,
  status text NOT NULL DEFAULT 'pending-signature' CHECK (status IN ('pending-signature','claimable','claimed','revoked')),
  claim_tx text,
  claimed_at timestamptz,
  PRIMARY KEY (chain_id, campaign_id, address),
  UNIQUE (chain_id, campaign_id, nonce),
  FOREIGN KEY (chain_id, campaign_id) REFERENCES campaigns (chain_id, id)
);

CREATE TABLE achievements (
  chain_id bigint NOT NULL,
  address text NOT NULL,
  badge text NOT NULL,
  earned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (chain_id, address, badge)
);

CREATE TABLE referral_codes (
  code text PRIMARY KEY CHECK (code ~ '^[A-Z0-9]{6,10}$'),
  owner_address text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE referral_uses (
  invitee_address text PRIMARY KEY,
  code text NOT NULL REFERENCES referral_codes (code),
  created_at timestamptz NOT NULL DEFAULT now(),
  qualified_at timestamptz,
  CHECK (invitee_address <> '')
);

CREATE TABLE notifications (
  chain_id bigint NOT NULL,
  id bigserial,
  address text NOT NULL,
  kind text NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz,
  PRIMARY KEY (chain_id, id)
);

CREATE TABLE reports (
  chain_id bigint NOT NULL,
  id bigserial,
  reporter text NOT NULL,
  target text,
  reason text NOT NULL CHECK (char_length(reason) <= 500),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','reviewed','dismissed','actioned')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (chain_id, id)
);

CREATE TABLE blocks (
  blocker text NOT NULL,
  blocked text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker, blocked),
  CHECK (blocker <> blocked)
);

CREATE TABLE friends (
  address text NOT NULL,
  friend text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (address, friend),
  CHECK (address <> friend)
);

CREATE TABLE disqualifications (
  chain_id bigint NOT NULL,
  address text NOT NULL,
  reason text NOT NULL,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  lifted_at timestamptz,
  PRIMARY KEY (chain_id, address, created_at)
);

CREATE TABLE admin_audit (
  id bigserial PRIMARY KEY,
  chain_id bigint NOT NULL,
  actor text NOT NULL,
  action text NOT NULL,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX admin_audit_chain ON admin_audit (chain_id, created_at DESC);

CREATE TABLE site_settings (
  chain_id bigint NOT NULL,
  key text NOT NULL,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (chain_id, key)
);

-- revenue ledger: only genuinely recorded entries. is_test marks Testnet demonstrations, which are never real income.
CREATE TABLE revenue_records (
  chain_id bigint NOT NULL,
  id bigserial,
  kind text NOT NULL CHECK (kind IN ('product-sale','sponsorship','subscription','ad','creator-support','expense','reward-expense','refund','treasury-receipt')),
  amount bigint NOT NULL,
  currency text NOT NULL DEFAULT 'USDC',
  tx_hash text,
  note text,
  is_test boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (chain_id, id)
);

CREATE TABLE rate_limits (
  key text NOT NULL,
  window_start timestamptz NOT NULL,
  count integer NOT NULL DEFAULT 0,
  PRIMARY KEY (key, window_start)
);
