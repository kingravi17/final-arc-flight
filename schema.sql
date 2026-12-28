CREATE TABLE IF NOT EXISTS flights (
 day TEXT, attempt TEXT PRIMARY KEY, pilot TEXT, name TEXT, country TEXT,
 score INTEGER, crash INTEGER, stamp INTEGER, source TEXT
);
CREATE INDEX IF NOT EXISTS leaderboard ON flights(day,pilot,score DESC);
CREATE INDEX IF NOT EXISTS recent ON flights(stamp);

-- Independent telemetry. Existing published results survive every deployment.
CREATE TABLE IF NOT EXISTS journeys (
 id INTEGER PRIMARY KEY,
 attempt TEXT NOT NULL UNIQUE, pilot TEXT NOT NULL,
 day TEXT NOT NULL, mode TEXT NOT NULL, mission INTEGER NOT NULL,
 airport TEXT NOT NULL, dest TEXT NOT NULL, outcome TEXT NOT NULL,
 reason TEXT NOT NULL, score INTEGER, seconds REAL NOT NULL,
 path TEXT NOT NULL, craft INTEGER NOT NULL, seq INTEGER NOT NULL,
 stamp INTEGER NOT NULL, source TEXT NOT NULL, stats TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS log_dates ON journeys(day,id DESC);
CREATE INDEX IF NOT EXISTS log_pilot ON journeys(pilot,id DESC);
CREATE INDEX IF NOT EXISTS log_scores ON journeys(mission,day,pilot,score DESC);
CREATE INDEX IF NOT EXISTS log_source ON journeys(source,stamp);
CREATE INDEX IF NOT EXISTS log_limit ON journeys(pilot,stamp);
CREATE INDEX IF NOT EXISTS legacy_pilot ON flights(pilot,day);
CREATE TABLE IF NOT EXISTS callsigns (number INTEGER PRIMARY KEY, pilot TEXT UNIQUE);
CREATE VIEW IF NOT EXISTS activity13 AS
 SELECT id,day AS date,pilot,attempt,mode,mission,airport,dest,reason,score,seconds,path,craft,stamp,stats,
 CASE WHEN outcome='active' AND stamp < (unixepoch()-300)*1000 THEN 'aborted' ELSE outcome END AS outcome
 FROM journeys
 UNION ALL
 SELECT -rowid,day,pilot,attempt,'daily',-1,'','','Historical score',score,0,'[]',0,stamp,'{}',
 CASE WHEN crash=1 THEN 'failure' ELSE 'success' END
 FROM flights f WHERE NOT EXISTS(SELECT 1 FROM journeys j WHERE j.attempt=f.attempt AND j.pilot=f.pilot);



-- Independent of the legacy named and flight-path tables. A receipt is an
-- unguessable, single-flight capability and never appears in a read response.
CREATE TABLE IF NOT EXISTS runs34 (
  receipt TEXT PRIMARY KEY, rules TEXT NOT NULL, version INTEGER NOT NULL,
  mission TEXT NOT NULL, seed INTEGER NOT NULL, day TEXT NOT NULL, started INTEGER NOT NULL,
  airport TEXT NOT NULL, dest TEXT NOT NULL, craft INTEGER NOT NULL,
  outcome TEXT NOT NULL CHECK(outcome IN ('success','failure','crash','abandoned')),
  seconds REAL NOT NULL, score INTEGER CHECK(score BETWEEN 0 AND 1000),
  metrics TEXT NOT NULL, published INTEGER NOT NULL DEFAULT 0,
  nickname TEXT, country TEXT, path TEXT,
  CHECK(nickname IS NULL OR published=1)
);
CREATE INDEX IF NOT EXISTS runs34_event ON runs34(rules,version,mission,day,score DESC);
CREATE INDEX IF NOT EXISTS runs34_day ON runs34(rules,version,day,mission);

-- Only future opt-ins. The country is coarse edge metadata, separate from
-- a nickname's chosen flag. Each row expires with its single-flight receipt.
CREATE TABLE IF NOT EXISTS runCountries40 (
  receipt TEXT PRIMARY KEY REFERENCES runs34(receipt) ON DELETE CASCADE,
  country TEXT NOT NULL CHECK(country GLOB '[A-Z][A-Z]')
);
