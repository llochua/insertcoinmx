-- LAB DRAFT ONLY. Do not apply to production before isolated integration tests.
-- Uses actual regular pack transaction (private_sync.pack_issues).
BEGIN;
LOCK TABLE private_sync.pack_issues IN SHARE ROW EXCLUSIVE MODE;

CREATE FUNCTION private_sync.avatar_milestone(p_have jsonb)
RETURNS integer LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  WITH slots(stage,id,legacy) AS (VALUES
    (1,'abuket','abuket'),
    (1,'arcade','arcade'),
    (1,'asteroids','asteroids'),
    (1,'aku','caritele'),
    (1,'collector','collector'),
    (1,'continue','continue'),
    (1,'controls','controls'),
    (1,'gameover','gameover'),
    (1,'gamepop','gamepop'),
    (1,'gatosamurai','gatosamurai'),
    (1,'bitwars','guardianes'),
    (1,'humangamer','humangamer'),
    (1,'hyrule','hyrule'),
    (1,'ochentas','invader'),
    (1,'kame','kame'),
    (1,'mainstream','mainstream'),
    (1,'mapa','mapa'),
    (1,'n64','n64'),
    (1,'nerv','nerv'),
    (1,'samus','samus'),
    (1,'blooper','sensei'),
    (1,'snes','snes'),
    (1,'sonic','sonic'),
    (1,'sv001','sv001'),
    (1,'x','x'),
    (2,'blowme','blowme'),
    (2,'fatman','bustfiction'),
    (2,'challenger','challenger'),
    (2,'chocarreros','chocarreros'),
    (2,'zodiac','docecasas'),
    (2,'futbolito','futbolito'),
    (2,'virtual','gojira'),
    (2,'triforce','gunsncontrols'),
    (2,'hipstermario','hipstermario'),
    (2,'poketaco','keepcalm'),
    (2,'levelup','levelup'),
    (2,'linkfloyd','linkfloyd'),
    (2,'mrkarate','mrkarate'),
    (2,'neo','neo'),
    (2,'nowloading','nowloading'),
    (2,'omkami','omkami'),
    (2,'oneplayer','oneplayer'),
    (2,'pikaball','pikaball'),
    (2,'pizzcipher','pizzcipher'),
    (2,'polystation','polystation'),
    (2,'robogodin','robogodin'),
    (2,'thankyou','thankyou'),
    (2,'tokyo3','tokyo3'),
    (2,'wirimask','wirimask'),
    (2,'zero','zero')
  ), hits AS (
    SELECT stage, EXISTS (
      SELECT 1 FROM pg_catalog.unnest(ARRAY['b','e','r','f']) AS v(variant)
      WHERE COALESCE((p_have->>(id||'_'||v.variant))::integer,0)>0
      OR COALESCE((p_have->>(legacy||'_'||v.variant))::integer,0)>0
    ) AS hit FROM slots
  )
  SELECT CASE WHEN count(*) FILTER (WHERE stage=1 AND hit)=25 THEN
    CASE WHEN count(*) FILTER (WHERE stage=2 AND hit)=25 THEN 50 ELSE 25 END
    ELSE 0 END FROM hits;
$$;
REVOKE ALL ON FUNCTION private_sync.avatar_milestone(jsonb) FROM PUBLIC,anon,authenticated;

CREATE TABLE private_sync.avatar_reward_progress (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  highest integer NOT NULL CHECK(highest IN(0,25,50)),
  pack_count integer NOT NULL DEFAULT 0 CHECK(pack_count BETWEEN 0 AND 9),
  launch_due boolean NOT NULL DEFAULT false
);
REVOKE ALL ON private_sync.avatar_reward_progress FROM PUBLIC,anon,authenticated;

CREATE TABLE public.avatar_reward_grants (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  avatar_id text NOT NULL CHECK(avatar_id IN ('cd-pirata','memory-card','mando-arcade','token','ranura-25c','crt','cassette','corazon-pixelado')),
  pack_id text NOT NULL,
  granted_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  PRIMARY KEY(user_id,avatar_id),
  UNIQUE(user_id,pack_id)
);
ALTER TABLE public.avatar_reward_grants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.avatar_reward_grants FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.avatar_reward_grants TO authenticated;
CREATE POLICY avatar_reward_read_own ON public.avatar_reward_grants
  FOR SELECT TO authenticated USING ((SELECT auth.uid())=user_id);

-- Existing snapshots receive one launch bonus, never a historical pack count.
-- Lock above serializes new pack inserts with activation.
INSERT INTO private_sync.avatar_reward_progress(user_id,highest,launch_due)
SELECT user_id,m,m>=25 FROM (
  SELECT s.user_id,private_sync.avatar_milestone(s.state->'data'->'have') AS m
  FROM public.player_snapshots s JOIN auth.users u ON u.id=s.user_id
  WHERE u.is_anonymous IS FALSE AND u.email_confirmed_at IS NOT NULL
) s;

CREATE FUNCTION private_sync.grant_avatar_after_regular_pack()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_have jsonb;
  v_before jsonb;
  v_card text;
  v_before_m integer;
  v_after_m integer;
  v_progress private_sync.avatar_reward_progress%ROWTYPE;
  v_available text[];
  v_pick text;
BEGIN
  IF NEW.kind NOT IN ('welcome','daily','extra') THEN RETURN NEW; END IF;
  -- Anonymous sessions use authenticated role too; check actual account status.
  IF NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id=NEW.user_id
    AND u.is_anonymous IS FALSE AND u.email_confirmed_at IS NOT NULL) THEN RETURN NEW; END IF;
  -- The issuer has already locked and updated the authoritative snapshot.
  SELECT state->'data'->'have' INTO STRICT v_have
    FROM public.player_snapshots WHERE user_id=NEW.user_id;
  v_before:=v_have;
  FOR v_card IN SELECT pg_catalog.jsonb_array_elements_text(NEW.cards) LOOP
    v_before:=pg_catalog.jsonb_set(v_before,ARRAY[v_card],
      pg_catalog.to_jsonb(GREATEST(0,COALESCE((v_before->>v_card)::integer,0)-1)),true);
  END LOOP;
  v_before_m:=private_sync.avatar_milestone(v_before);
  v_after_m:=private_sync.avatar_milestone(v_have);
  INSERT INTO private_sync.avatar_reward_progress(user_id,highest)
    VALUES(NEW.user_id,v_before_m) ON CONFLICT(user_id) DO NOTHING;
  SELECT * INTO STRICT v_progress FROM private_sync.avatar_reward_progress
    WHERE user_id=NEW.user_id FOR UPDATE;
  SELECT pg_catalog.array_agg(a.id ORDER BY a.id) INTO v_available
    FROM (VALUES ('cd-pirata',25),('memory-card',25),('mando-arcade',25),('token',25),
          ('ranura-25c',50),('crt',50),('cassette',50),('corazon-pixelado',50)) a(id,threshold)
    WHERE a.threshold<=GREATEST(v_progress.highest,v_before_m)
      AND NOT EXISTS (SELECT 1 FROM public.avatar_reward_grants g
        WHERE g.user_id=NEW.user_id AND g.avatar_id=a.id);
  IF COALESCE(pg_catalog.cardinality(v_available),0)=0 THEN
    v_progress.pack_count:=0;
  ELSIF v_progress.launch_due OR v_progress.pack_count=9 THEN
    v_pick:=v_available[1+pg_catalog.floor(pg_catalog.random()*pg_catalog.cardinality(v_available))::integer];
    INSERT INTO public.avatar_reward_grants(user_id,avatar_id,pack_id)
      VALUES(NEW.user_id,v_pick,NEW.pack_id);
    v_progress.launch_due:=false;
    v_progress.pack_count:=0;
  ELSE
    v_progress.pack_count:=v_progress.pack_count+1;
  END IF;
  UPDATE private_sync.avatar_reward_progress SET
    highest=GREATEST(v_progress.highest,v_before_m,v_after_m),
    pack_count=v_progress.pack_count,launch_due=v_progress.launch_due
    WHERE user_id=NEW.user_id;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private_sync.grant_avatar_after_regular_pack() FROM PUBLIC,anon,authenticated;
-- AFTER INSERT runs in the same transaction as pack issuance. An idempotent
-- retry returns the existing pack without inserting again. Any failure rolls back
-- both grants and pack; validate thoroughly on isolated DB before deployment.
CREATE TRIGGER avatar_reward_on_regular_pack
AFTER INSERT ON private_sync.pack_issues FOR EACH ROW
EXECUTE FUNCTION private_sync.grant_avatar_after_regular_pack();
COMMIT;
