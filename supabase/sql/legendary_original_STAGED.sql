-- STAGED · NO APLICADO. Legendary de la colección Original (23 dic 2026).
-- Requiere autorización expresa de Jos. ORDEN: 1) publicar el sitio, 2) aplicar este archivo
-- (queda apagado), 3) encender con: update private_sync.legendary_config set enabled=true;
-- Partió de las funciones en producción al 23 dic 2026: si cambiaron, regenerar antes de aplicar.
-- Las Legendary viven en data.leg, no en data.have: no alteran avance, canje, avatares ni reta.
-- Las cartas ya emitidas se conservan aunque se apague.
BEGIN;
CREATE TABLE IF NOT EXISTS private_sync.legendary_config(
  singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton), enabled boolean NOT NULL DEFAULT false);
INSERT INTO private_sync.legendary_config DEFAULT VALUES ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS private_sync.legendary_pool(
  card_key text PRIMARY KEY, design text NOT NULL UNIQUE, CHECK(card_key=design||'_l'));
ALTER TABLE private_sync.legendary_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE private_sync.legendary_pool ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private_sync.legendary_config,private_sync.legendary_pool FROM PUBLIC,anon,authenticated;
INSERT INTO private_sync.legendary_pool(card_key,design) VALUES
  ('arcade_l','arcade'),
  ('abuket_l','abuket'),
  ('asteroids_l','asteroids'),
  ('aku_l','aku'),
  ('collector_l','collector'),
  ('continue_l','continue'),
  ('controls_l','controls'),
  ('bitwars_l','bitwars'),
  ('blooper_l','blooper'),
  ('gatosamurai_l','gatosamurai'),
  ('humangamer_l','humangamer'),
  ('mainstream_l','mainstream'),
  ('mapa_l','mapa'),
  ('n64_l','n64'),
  ('nerv_l','nerv'),
  ('ochentas_l','ochentas'),
  ('samus_l','samus'),
  ('sonic_l','sonic'),
  ('sv001_l','sv001'),
  ('blowme_l','blowme'),
  ('challenger_l','challenger'),
  ('chocarreros_l','chocarreros'),
  ('fatman_l','fatman'),
  ('futbolito_l','futbolito'),
  ('pizzcipher_l','pizzcipher'),
  ('poketaco_l','poketaco'),
  ('virtual_l','virtual')
ON CONFLICT DO NOTHING;
CREATE OR REPLACE FUNCTION private_sync.legendary_enabled() RETURNS boolean
LANGUAGE sql STABLE SET search_path TO '' AS $$
 select coalesce((select enabled from private_sync.legendary_config where singleton),false)
$$;
REVOKE ALL ON FUNCTION private_sync.legendary_enabled() FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.issue_player_pack(p_request_id uuid, p_expected_revision bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_state jsonb;
  v_data jsonb;
  v_have jsonb;
  v_pk jsonb;
  v_cards jsonb := '[]'::jsonb;
  v_rev bigint;
  v_previous private_sync.pack_issues%ROWTYPE;
  v_kind text;
  v_card text;
  v_variant text;
  v_id text;
  v_today text;
  v_cycle bigint;
  v_last_cycle bigint;
  v_welcome integer;
  v_free_used integer;
  v_extra integer;
  v_first boolean;
  v_roll double precision;
  v_count integer;
  v_i integer;
  v_level1 constant text[] := ARRAY['arcade','abuket','asteroids','ochentas','controls','collector','gamepop','mainstream','mapa','n64','snes','sonic','samus','hyrule','x','sv001','humangamer','continue','gameover','kame','nerv','gatosamurai','bitwars','blooper','aku']::text[];
  v_level2 constant text[] := ARRAY['blowme','challenger','neo','polystation','nowloading','levelup','oneplayer','linkfloyd','wirimask','zero','thankyou','triforce','omkami','hipstermario','pikaball','poketaco','tokyo3','zodiac','futbolito','virtual','mrkarate','robogodin','chocarreros','pizzcipher','fatman']::text[];
  v_allowed text[];
  v_discovered integer;
  v_leg jsonb;
  v_legendary text[];
BEGIN
  IF NOT private_sync.can_access_game(v_uid) THEN
    RAISE EXCEPTION 'Sesión de juego no autorizada' USING ERRCODE='42501';
  END IF;
  IF p_request_id IS NULL OR p_expected_revision IS NULL
     OR p_expected_revision < 1 THEN
    RAISE EXCEPTION 'Petición inválida' USING ERRCODE='22023';
  END IF;

  -- Bloqueo por usuario: el segundo dispositivo espera, luego observa
  -- la nueva revisión y no consume otra cuota con un estado obsoleto.
  SELECT state,revision INTO v_state,v_rev
    FROM public.player_snapshots WHERE user_id=v_uid FOR UPDATE;
  IF NOT FOUND THEN
    RETURN pg_catalog.jsonb_build_object('status','no_snapshot');
  END IF;

  -- La misma solicitud conserva siempre las mismas cinco cartas.
  -- También es seguro reintentar después de perder la respuesta HTTP.
  SELECT * INTO v_previous FROM private_sync.pack_issues
    WHERE user_id=v_uid AND request_id=p_request_id;
  IF FOUND THEN
    RETURN pg_catalog.jsonb_build_object(
      'status','duplicate',
      'pack_id',v_previous.pack_id,
      'kind',v_previous.kind,
      'cards',v_previous.cards,
      'revision',v_rev,
      'state',v_state
    );
  END IF;

  IF v_rev <> p_expected_revision THEN
    RETURN pg_catalog.jsonb_build_object('status','conflict','revision',v_rev);
  END IF;
  IF v_state->>'app' IS DISTINCT FROM 'insertcoinmx-album'
    OR v_state->>'format' IS DISTINCT FROM '2'
    OR pg_catalog.jsonb_typeof(v_state->'data'->'have') <> 'object'
    OR pg_catalog.jsonb_typeof(v_state->'data'->'rate') <> 'object'
    OR COALESCE(v_state->'data'->>'test','0') <> '0' THEN
    RAISE EXCEPTION 'Snapshot no compatible' USING ERRCODE='22023';
  END IF;

  v_data := v_state->'data';
  v_have := v_data->'have';
  v_pk := COALESCE(v_data->'pk','[]'::jsonb);
  IF pg_catalog.jsonb_typeof(v_pk) <> 'array' THEN
    RAISE EXCEPTION 'Historial inválido' USING ERRCODE='22023';
  END IF;
  v_cycle := pg_catalog.floor(extract(epoch FROM pg_catalog.now()) / 21600)::bigint;
  v_today := pg_catalog.to_char(pg_catalog.timezone('America/Monterrey', pg_catalog.now()),'YYYY-MM-DD');
  v_last_cycle := COALESCE((v_data->>'freeCycle')::bigint,-1);
  v_welcome := COALESCE((v_data->>'welcomeLeft')::integer,
    CASE WHEN v_have='{}'::jsonb AND v_pk='[]'::jsonb THEN 3 ELSE 0 END);
  v_free_used := COALESCE((v_data->>'freeUsed')::integer,0);
  v_extra := COALESCE((v_data->>'extra')::integer,0);
  IF v_welcome NOT BETWEEN 0 AND 5
     OR v_free_used NOT BETWEEN 0 AND 2
     OR v_extra NOT BETWEEN 0 AND 999 THEN
    RAISE EXCEPTION 'Cuota inválida' USING ERRCODE='22023';
  END IF;

  v_first := COALESCE(v_data->>'fg','0') <> '1'
    AND v_have='{}'::jsonb
    AND v_pk='[]'::jsonb
    AND COALESCE(v_data->>'last','')='';

  IF v_welcome>0 THEN
    v_kind:='welcome';
  ELSIF v_last_cycle<v_cycle OR (v_last_cycle=v_cycle AND v_free_used<2) THEN
    v_kind:='daily';
  ELSIF v_extra>0 THEN
    v_kind:='extra';
  ELSE
    RETURN pg_catalog.jsonb_build_object(
      'status','no_packs','revision',v_rev,'state',v_state);
  END IF;

  -- Freeze eligibility for the entire pack using the locked authoritative snapshot.
  SELECT count(*) INTO v_discovered FROM pg_catalog.unnest(v_level1) AS d(id)
    WHERE EXISTS (SELECT 1 FROM pg_catalog.unnest(ARRAY['b','e','r','f']::text[]) AS v(variant)
      WHERE COALESCE((v_have->>(d.id||'_'||v.variant))::integer,0)>0
         OR COALESCE((v_have->>((CASE d.id WHEN 'ochentas' THEN 'invader' WHEN 'blooper' THEN 'sensei' WHEN 'aku' THEN 'caritele' WHEN 'bitwars' THEN 'guardianes' ELSE d.id END)||'_'||v.variant))::integer,0)>0);
  v_allowed := CASE WHEN v_discovered=25 THEN v_level1||v_level2 ELSE v_level1 END;

  -- Legendary: 1 % global, tomado de las Base (1/74 de cada Base). Solo diseños habilitados
  -- que la cuenta ya tenía en 4/4 ANTES de este sobre y con ilustración aprobada.
  -- Sin elegibles o con el interruptor apagado, la Base se queda como Base.
  v_leg := CASE WHEN pg_catalog.jsonb_typeof(v_data->'leg')='object' THEN v_data->'leg' ELSE '{}'::jsonb END;
  IF private_sync.legendary_enabled() THEN
    SELECT pg_catalog.array_agg(p.card_key ORDER BY p.card_key) INTO v_legendary
      FROM private_sync.legendary_pool p
     WHERE p.design=ANY(v_allowed)
       AND NOT EXISTS (SELECT 1 FROM pg_catalog.unnest(ARRAY['b','e','r','f']::text[]) AS q(variant)
         WHERE COALESCE((v_have->>(p.design||'_'||q.variant))::integer,0)<1);
  END IF;

  -- 3 Base, 4º Base en 70% / especial 30%, 5º especial.
  -- Probabilidad de especiales: Holo 17 / Dorada 6.6 / Full 2.4.
  -- En el primer sobre de un jugador nuevo, el 5º es Full.
  FOR v_i IN 1..5 LOOP
    IF v_i<=3 OR (v_i=4 AND pg_catalog.random()>=0.30) THEN
      v_variant:='b';
    ELSIF v_i=5 AND v_first THEN
      v_variant:='f';
    ELSE
      v_roll := pg_catalog.random() * 26;
      v_variant := CASE WHEN v_roll<17 THEN 'e'
                        WHEN v_roll<23.6 THEN 'r'
                        ELSE 'f' END;
    END IF;
    IF v_variant='b' AND v_legendary IS NOT NULL AND pg_catalog.random()<1.0/74 THEN
      v_card := v_legendary[1+pg_catalog.floor(pg_catalog.random()*pg_catalog.cardinality(v_legendary))::integer];
      v_leg := pg_catalog.jsonb_set(v_leg,ARRAY[v_card],
        pg_catalog.to_jsonb(LEAST(COALESCE((v_leg->>v_card)::integer,0)+1,9999)),true);
      v_cards := v_cards || pg_catalog.jsonb_build_array(v_card);
      CONTINUE;
    END IF;
    SELECT card_key INTO v_card FROM private_sync.pack_pool
      WHERE variant=v_variant AND pg_catalog.split_part(card_key,'_',1)=ANY(v_allowed)
      ORDER BY pg_catalog.random() LIMIT 1;
    IF v_card IS NULL THEN
      RAISE EXCEPTION 'Pool incompleto: %',v_variant USING ERRCODE='22023';
    END IF;
    v_count := COALESCE((v_have->>v_card)::integer,0)+1;
    IF v_count>9999 THEN
      RAISE EXCEPTION 'Cantidad de carta fuera de rango' USING ERRCODE='22023';
    END IF;
    v_have := pg_catalog.jsonb_set(v_have,ARRAY[v_card],pg_catalog.to_jsonb(v_count),true);
    v_cards := v_cards || pg_catalog.jsonb_build_array(v_card);
  END LOOP;

  v_id := pg_catalog.substr(pg_catalog.replace(pg_catalog.gen_random_uuid()::text,'-',''),1,16);
  v_pk := v_pk || pg_catalog.jsonb_build_array(v_id);
  IF pg_catalog.jsonb_array_length(v_pk)>30 THEN
    SELECT pg_catalog.jsonb_agg(value ORDER BY ordinality) INTO v_pk
      FROM pg_catalog.jsonb_array_elements(v_pk) WITH ORDINALITY AS t(value,ordinality)
      WHERE ordinality > pg_catalog.jsonb_array_length(v_pk)-30;
  END IF;

  v_data := pg_catalog.jsonb_set(v_data,'{have}',v_have,true);
  IF v_leg <> '{}'::jsonb THEN v_data := pg_catalog.jsonb_set(v_data,'{leg}',v_leg,true); END IF;
  v_data := pg_catalog.jsonb_set(v_data,'{pk}',v_pk,true);
  v_data := pg_catalog.jsonb_set(v_data,'{fg}','1'::jsonb,true);
  v_data := pg_catalog.jsonb_set(v_data,'{last}',pg_catalog.to_jsonb(v_today),true);
  IF v_kind='welcome' THEN
    v_welcome:=v_welcome-1;
    v_data:=pg_catalog.jsonb_set(v_data,'{welcomeLeft}',pg_catalog.to_jsonb(v_welcome),true);
    -- La bienvenida no consume los dos sobres de la franja vigente.
  ELSIF v_kind='daily' THEN
    v_data:=pg_catalog.jsonb_set(v_data,'{freeCycle}',pg_catalog.to_jsonb(v_cycle),true);
    v_data:=pg_catalog.jsonb_set(v_data,'{freeUsed}',
      pg_catalog.to_jsonb(CASE WHEN v_last_cycle=v_cycle THEN v_free_used+1 ELSE 1 END),true);
    v_data:=pg_catalog.jsonb_set(v_data,'{freeDay}',pg_catalog.to_jsonb(v_today),true);
  ELSE
    v_data:=pg_catalog.jsonb_set(v_data,'{extra}',pg_catalog.to_jsonb(v_extra-1),true);
  END IF;
  v_state:=pg_catalog.jsonb_set(v_state,'{data}',v_data,true);

  UPDATE public.player_snapshots
     SET state=v_state,revision=revision+1,updated_at=pg_catalog.now()
   WHERE user_id=v_uid RETURNING revision INTO v_rev;
  INSERT INTO private_sync.pack_issues(user_id,request_id,pack_id,cards,kind,snapshot_revision)
    VALUES(v_uid,p_request_id,v_id,v_cards,v_kind,v_rev);
  RETURN pg_catalog.jsonb_build_object(
    'status','issued','pack_id',v_id,'kind',v_kind,
    'cards',v_cards,'revision',v_rev,'state',v_state
  );
END
$function$;

CREATE OR REPLACE FUNCTION public.sync_player_snapshot(p_expected_revision bigint, p_state jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_revision bigint;
  v_prior_state jsonb;
BEGIN
  IF NOT private_sync.can_access_game(v_user_id) THEN
    RAISE EXCEPTION 'Sesión de juego no autorizada' USING ERRCODE='42501';
  END IF;
  -- No aceptar el alta con un respaldo suministrado por el cliente.
  -- Solo ensure_player_snapshot() crea colecciones iniciales sin cartas.
  IF p_expected_revision IS NULL OR p_expected_revision < 1 THEN
    RAISE EXCEPTION 'Alta inicial solo mediante ensure_player_snapshot'
      USING ERRCODE='42501';
  END IF;
  IF p_state IS NULL OR pg_catalog.jsonb_typeof(p_state) <> 'object'
     OR p_state->>'app' IS DISTINCT FROM 'insertcoinmx-album'
     OR p_state->>'format' IS DISTINCT FROM '2'
     OR pg_catalog.jsonb_typeof(p_state->'data') <> 'object'
     OR pg_catalog.jsonb_typeof(p_state->'data'->'have') <> 'object'
     OR pg_catalog.jsonb_typeof(p_state->'data'->'rate') <> 'object'
     OR (p_state ? 'ext' AND pg_catalog.jsonb_typeof(p_state->'ext') <> 'object')
     OR pg_catalog.octet_length(p_state::text) > 1048576 THEN
    RAISE EXCEPTION 'Respaldo incompatible' USING ERRCODE='22023';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_catalog.jsonb_each(p_state->'data'->'have') AS c(k,v)
    WHERE k !~ '^[a-z0-9]{1,40}_[berf]$'
       OR pg_catalog.jsonb_typeof(v) <> 'number'
       OR v::text !~ '^[1-9][0-9]{0,3}$'
       OR (v::text)::integer > 9999
  ) OR EXISTS (
    SELECT 1 FROM pg_catalog.jsonb_each(p_state->'data'->'rate') AS r(k,v)
    WHERE k !~ '^[a-z0-9]{1,40}$'
       OR v::text !~ '^[0-3]$'
  ) THEN
    RAISE EXCEPTION 'Cartas o calificaciones inválidas' USING ERRCODE='22023';
  END IF;


  -- Rechazar claves maliciosas recursivamente y cuotas inconsistentes.
  IF p_state @? '$.**."__proto__"'
    OR p_state @? '$.**."constructor"'
    OR p_state @? '$.**."prototype"' THEN
    RAISE EXCEPTION 'Clave JSON insegura' USING ERRCODE='22023';
  END IF;
  IF p_state->'data' ? 'welcomeLeft'
     AND (p_state->'data'->'welcomeLeft')::text !~ '^[0-5]$' THEN
    RAISE EXCEPTION 'Cuota de bienvenida inválida' USING ERRCODE='22023';
  END IF;
  IF p_state->'data' ? 'freeUsed'
     AND (p_state->'data'->'freeUsed')::text !~ '^[0-2]$' THEN
    RAISE EXCEPTION 'Cuota diaria inválida' USING ERRCODE='22023';
  END IF;
  IF p_state->'data' ? 'extra'
     AND (p_state->'data'->'extra')::text !~ '^(0|[1-9][0-9]{0,2})$' THEN
    RAISE EXCEPTION 'Sobres extra inválidos' USING ERRCODE='22023';
  END IF;
  IF p_state->'data' ? 'freeCycle'
     AND (p_state->'data'->'freeCycle')::text !~ '^(0|[1-9][0-9]{0,8})$' THEN
    RAISE EXCEPTION 'Ciclo inválido' USING ERRCODE='22023';
  END IF;
  IF p_state->'data' ? 'test'
     AND p_state->'data'->'test' <> '0'::jsonb THEN
    RAISE EXCEPTION 'Modo de prueba no sincronizable' USING ERRCODE='22023';
  END IF;
  IF p_state->'data' ? 'pk' THEN
    IF pg_catalog.jsonb_typeof(p_state->'data'->'pk') <> 'array' THEN
      RAISE EXCEPTION 'Historial de sobres inválido' USING ERRCODE='22023';
    END IF;
    IF pg_catalog.jsonb_array_length(p_state->'data'->'pk') > 30
      OR EXISTS(
        SELECT 1 FROM pg_catalog.jsonb_array_elements(p_state->'data'->'pk') AS e(v)
        WHERE pg_catalog.jsonb_typeof(v) <> 'string'
           OR (v #>> '{}') !~ '^[a-z0-9]{6,24}$'
      ) OR EXISTS(
        SELECT 1 FROM pg_catalog.jsonb_array_elements_text(p_state->'data'->'pk') AS p(id)
        GROUP BY p.id HAVING count(*) > 1
      ) THEN
      RAISE EXCEPTION 'Sobres duplicados o malformados' USING ERRCODE='22023';
    END IF;
  END IF;

  -- Impedir que el antiguo respaldo CAS se convierta en un endpoint para
  -- fabricarse cartas, sobres, cuotas o canjes. Solo issue_player_pack y
  -- exchange_duplicate_cards podrán escribir estos campos del snapshot.
  IF p_expected_revision > 0 THEN
    SELECT state INTO v_prior_state FROM public.player_snapshots
     WHERE user_id=v_user_id FOR UPDATE;
    IF v_prior_state IS NOT NULL AND (
      p_state->'data'->'have' IS DISTINCT FROM v_prior_state->'data'->'have'
      OR p_state->'data'->'leg' IS DISTINCT FROM v_prior_state->'data'->'leg'
      OR p_state->'data'->'pk' IS DISTINCT FROM v_prior_state->'data'->'pk'
      OR p_state->'data'->'fg' IS DISTINCT FROM v_prior_state->'data'->'fg'
      OR p_state->'data'->'last' IS DISTINCT FROM v_prior_state->'data'->'last'
      OR p_state->'data'->'extra' IS DISTINCT FROM v_prior_state->'data'->'extra'
      OR p_state->'data'->'welcomeLeft' IS DISTINCT FROM v_prior_state->'data'->'welcomeLeft'
      OR p_state->'data'->'welcomeTotal' IS DISTINCT FROM v_prior_state->'data'->'welcomeTotal'
      OR p_state->'data'->'freeDay' IS DISTINCT FROM v_prior_state->'data'->'freeDay'
      OR p_state->'data'->'freeUsed' IS DISTINCT FROM v_prior_state->'data'->'freeUsed'
      OR p_state->'data'->'freeCycle' IS DISTINCT FROM v_prior_state->'data'->'freeCycle'
      OR p_state->'data'->'test' IS DISTINCT FROM v_prior_state->'data'->'test'
      OR p_state->'ext' IS DISTINCT FROM v_prior_state->'ext'
    ) THEN
      RAISE EXCEPTION 'Cartas y cuotas son controladas por el servidor'
        USING ERRCODE='42501';
    END IF;
  END IF;

  -- Solamente se actualizan snapshots existentes, nunca se insertan.
  UPDATE public.player_snapshots
     SET state=p_state, revision=revision+1, updated_at=pg_catalog.now()
   WHERE user_id=v_user_id AND revision=p_expected_revision
  RETURNING revision INTO v_revision;
  IF v_revision IS NOT NULL THEN
    RETURN pg_catalog.jsonb_build_object('status','updated','revision',v_revision);
  END IF;

  SELECT revision INTO v_revision FROM public.player_snapshots
   WHERE user_id=v_user_id;
  RETURN pg_catalog.jsonb_build_object('status','conflict','revision',v_revision);
END
$function$;

CREATE OR REPLACE FUNCTION public.import_guest_collection(p_state jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 v_uid uuid := auth.uid();
 v_old jsonb;
 v_revision bigint;
 v_new_revision bigint;
BEGIN
 IF v_uid IS NULL OR coalesce((auth.jwt()->>'is_anonymous')::boolean,false)
   OR NOT EXISTS(SELECT 1 FROM auth.users WHERE id=v_uid AND email_confirmed_at IS NOT NULL) THEN
  RAISE EXCEPTION 'Se requiere cuenta con correo confirmado' USING ERRCODE='42501';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM private_sync.sync_lab_allowlist WHERE user_id=v_uid) THEN
  RAISE EXCEPTION 'Importación disponible solo en laboratorio' USING ERRCODE='42501';
 END IF;
 IF p_state IS NULL OR pg_catalog.jsonb_typeof(p_state)<>'object'
   OR p_state->>'app' IS DISTINCT FROM 'insertcoinmx-album'
   OR p_state->>'format' IS DISTINCT FROM '2'
   OR pg_catalog.jsonb_typeof(p_state->'data')<>'object'
   OR pg_catalog.jsonb_typeof(p_state->'data'->'have')<>'object'
   OR pg_catalog.jsonb_typeof(p_state->'data'->'rate')<>'object'
   OR (p_state ? 'ext' AND pg_catalog.jsonb_typeof(p_state->'ext')<>'object')
   OR pg_catalog.octet_length(p_state::text)>1048576 THEN
  RAISE EXCEPTION 'Colección incompatible' USING ERRCODE='22023';
 END IF;
 IF EXISTS(
  SELECT 1 FROM pg_catalog.jsonb_each(p_state->'data'->'have') AS c(k,v)
  WHERE k !~ '^[a-z0-9]{1,40}_[berf]$'
    OR v::text !~ '^[1-9][0-9]{0,3}$'
 ) OR EXISTS(
  SELECT 1 FROM pg_catalog.jsonb_each(p_state->'data'->'rate') AS r(k,v)
  WHERE k !~ '^[a-z0-9]{1,40}$'
    OR v::text !~ '^[0-3]$'
 ) OR COALESCE((p_state->'data'->>'test')::text,'0') <> '0' THEN
  RAISE EXCEPTION 'Cartas o calificaciones incompatibles' USING ERRCODE='22023';
 END IF;
 IF p_state->'data' ? 'leg' AND (pg_catalog.jsonb_typeof(p_state->'data'->'leg')<>'object' OR EXISTS(
  SELECT 1 FROM pg_catalog.jsonb_each(CASE WHEN pg_catalog.jsonb_typeof(p_state->'data'->'leg')='object' THEN p_state->'data'->'leg' ELSE '{}'::jsonb END) AS l(k,v)
  WHERE v::text !~ '^[1-9][0-9]{0,3}$'
    OR NOT EXISTS(SELECT 1 FROM private_sync.legendary_pool p WHERE p.card_key=l.k))) THEN
  RAISE EXCEPTION 'Legendary incompatible' USING ERRCODE='22023';
 END IF;
 IF (p_state->'data' ? 'pk' AND (
   pg_catalog.jsonb_typeof(p_state->'data'->'pk')<>'array'
   OR pg_catalog.jsonb_array_length(p_state->'data'->'pk')>30
 )) OR (p_state->'data' ? 'welcomeLeft' AND (p_state->'data'->>'welcomeLeft') !~ '^[0-5]$')
    OR (p_state->'data' ? 'welcomeTotal' AND ((p_state->'data'->>'welcomeTotal') NOT IN ('3','5') OR (p_state->'data'->>'welcomeLeft')::integer>(p_state->'data'->>'welcomeTotal')::integer))
    OR (p_state->'data' ? 'freeUsed' AND (p_state->'data'->>'freeUsed') !~ '^[0-2]$')
    OR (p_state->'data' ? 'extra' AND (p_state->'data'->>'extra') !~ '^(0|[1-9][0-9]{0,2})$') THEN
  RAISE EXCEPTION 'Cuotas incompatibles' USING ERRCODE='22023';
 END IF;
 IF (SELECT count(*) FROM pg_catalog.jsonb_each(p_state->'data'->'have'))>2000 THEN
  RAISE EXCEPTION 'Demasiadas variantes' USING ERRCODE='22023';
 END IF;

 SELECT state,revision INTO v_old,v_revision
 FROM public.player_snapshots WHERE user_id=v_uid FOR UPDATE;
 IF FOUND THEN
  -- Cuenta inicializada pero sin ninguna jugada: la colección invitada puede
  -- sustituir SOLO esa ficha vacía. Si hubo actividad real, conflicto.
  IF v_revision=1
    AND v_old->'data'->'have'='{}'::jsonb
    AND v_old->'data'->'rate'='{}'::jsonb
    AND v_old->'data'->'pk'='[]'::jsonb
    AND v_old->'data'->>'welcomeLeft'=coalesce(v_old->'data'->>'welcomeTotal','5')
    AND v_old->'data'->>'fg'='0'
    AND NOT EXISTS(SELECT 1 FROM private_sync.pack_issues WHERE user_id=v_uid)
    AND NOT EXISTS(SELECT 1 FROM private_sync.pack_exchanges WHERE user_id=v_uid) THEN
   UPDATE public.player_snapshots
     SET state=p_state,revision=revision+1,updated_at=pg_catalog.now()
    WHERE user_id=v_uid AND revision=v_revision
    RETURNING revision INTO v_new_revision;
   RETURN pg_catalog.jsonb_build_object('status','imported','state',p_state,'revision',v_new_revision);
  END IF;
  RETURN pg_catalog.jsonb_build_object('status','conflict','state',v_old,'revision',v_revision);
 END IF;
 INSERT INTO public.player_snapshots(user_id,game_format,revision,state)
 VALUES(v_uid,2,1,p_state) ON CONFLICT (user_id) DO NOTHING
 RETURNING revision INTO v_new_revision;
 IF v_new_revision IS NOT NULL THEN
  RETURN pg_catalog.jsonb_build_object('status','imported','state',p_state,'revision',v_new_revision);
 END IF;
 SELECT state,revision INTO v_old,v_revision FROM public.player_snapshots WHERE user_id=v_uid;
 RETURN pg_catalog.jsonb_build_object('status','conflict','state',v_old,'revision',v_revision);
END
$function$;

CREATE OR REPLACE FUNCTION public.icmx_player_leaderboards()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 v_metric text;
 v_rows jsonb;
 v_result jsonb := '{}'::jsonb;
BEGIN
 FOR v_metric IN
  SELECT pg_catalog.unnest(ARRAY['pts','cards','designs','duplicates','ratings']::text[])
 LOOP
  WITH identities AS (
   SELECT s.user_id,s.state,
    CASE WHEN s.state->'data'->>'ini' ~ '^[A-Z0-9!?*+.@#$%-]{3}$'
         THEN s.state->'data'->>'ini'
         ELSE u.raw_user_meta_data->>'icmx_initials' END AS ini,
    pg_catalog.lower(p.public_handle) AS handle
   FROM public.player_snapshots s
   JOIN auth.users u ON u.id=s.user_id
   JOIN public.player_profiles p ON p.user_id=s.user_id
   WHERE s.game_format=2
     AND s.state->>'app'='insertcoinmx-album'
     AND s.state->>'format'='2'
     -- Solo cuentas permanentes con correo confirmado y perfil público.
     -- Invitados verificados pueden opinar, pero no ocupar rankings.
     AND u.is_anonymous IS FALSE
     AND u.email_confirmed_at IS NOT NULL
     AND p.is_public IS TRUE
  ),
  eligible AS (
   SELECT * FROM identities
   WHERE ini ~ '^[A-Z0-9!?*+.@#$%-]{3}$'
     AND handle ~ '^[a-z0-9_]{3,20}$'
  ),
  holdings AS (
   SELECT e.user_id,c.key,(c.value #>> '{}')::integer AS quantity
   FROM eligible e CROSS JOIN LATERAL pg_catalog.jsonb_each(coalesce(e.state->'data'->'have','{}'::jsonb)) c(key,value)
   WHERE c.key ~ '^[a-z0-9]{1,40}_[berf]$' AND c.value::text ~ '^[1-9][0-9]{0,3}$'
     AND EXISTS(SELECT 1 FROM private_sync.pack_pool pool WHERE pool.card_key=c.key)
   UNION ALL
   SELECT e.user_id,l.key,(l.value #>> '{}')::integer
   FROM eligible e CROSS JOIN LATERAL pg_catalog.jsonb_each(coalesce(e.state->'data'->'leg','{}'::jsonb)) l(key,value)
   WHERE l.value::text ~ '^[1-9][0-9]{0,3}$'
     AND EXISTS(SELECT 1 FROM private_sync.legendary_pool pool WHERE pool.card_key=l.key)
   UNION ALL
   SELECT i.user_id,CASE WHEN c.key ~ '^ngnavidadgamer_[berf]$' THEN substring(c.key from 3) ELSE c.key END,(c.value #>> '{}')::integer
   FROM private_sync.navidad_inventory i JOIN eligible e ON e.user_id=i.user_id
   CROSS JOIN LATERAL pg_catalog.jsonb_each(i.have) c(key,value)
  ),
  combined AS (
   SELECT user_id,key,sum(quantity) AS quantity FROM holdings GROUP BY user_id,key
  ),
  cards AS (
   SELECT user_id,count(*)::integer AS cards,
    count(DISTINCT regexp_replace(regexp_replace(key,'_[berfl]$',''),'^ngnavidadgamer$','navidadgamer'))::integer AS designs,
    coalesce(sum(greatest(quantity-1,0)),0)::integer AS duplicates
   FROM combined GROUP BY user_id
  ),
  rated AS (
   SELECT e.user_id,pg_catalog.count(*)::integer AS ratings
   FROM eligible e
   CROSS JOIN LATERAL pg_catalog.jsonb_each(
    coalesce(e.state->'data'->'rate','{}'::jsonb)
   ) AS k(design,level)
   WHERE k.design ~ '^[a-z0-9]{1,40}$'
     AND k.level::text ~ '^[0-3]$'
     AND EXISTS(
      SELECT 1 FROM private_sync.pack_pool pool
      WHERE pg_catalog.left(pool.card_key,pg_catalog.length(pool.card_key)-2)=k.design
     )
   GROUP BY e.user_id
  ),
  earned AS (
   SELECT pi.user_id,card.key
   FROM private_sync.pack_issues pi CROSS JOIN LATERAL pg_catalog.jsonb_array_elements_text(pi.cards) AS card(key)
   WHERE card.key ~ '^[a-z0-9]{1,40}_[berf]$'
   AND EXISTS(SELECT 1 FROM private_sync.pack_pool pool WHERE pool.card_key=card.key)
   UNION
   SELECT pi.user_id,card.key
   FROM private_sync.pack_issues pi CROSS JOIN LATERAL pg_catalog.jsonb_array_elements_text(pi.cards) AS card(key)
   WHERE EXISTS(SELECT 1 FROM private_sync.legendary_pool pool WHERE pool.card_key=card.key)
   UNION
   SELECT nr.user_id, CASE WHEN card.key ~ '^ngnavidadgamer_[berf]$' THEN substring(card.key from 3) ELSE card.key END
   FROM private_sync.navidad_requests nr CROSS JOIN LATERAL pg_catalog.jsonb_array_elements_text(nr.cards) AS card(key)
   WHERE nr.action='open'
  ),
  points AS (
   SELECT user_id,pg_catalog.sum(
    CASE pg_catalog.right(key,1)
     WHEN 'b' THEN 10 WHEN 'e' THEN 25
     WHEN 'r' THEN 50 WHEN 'f' THEN 100 WHEN 'l' THEN 250 ELSE 0 END
   )::integer AS pts
   FROM earned GROUP BY user_id
  ),
  metrics AS (
   SELECT e.user_id,e.ini,e.handle,
    coalesce(c.cards,0) AS cards,
    coalesce(c.designs,0) AS designs,
    coalesce(c.duplicates,0) AS duplicates,
    coalesce(r.ratings,0) AS ratings,
    coalesce(p.pts,0) AS pts
   FROM eligible e
   LEFT JOIN cards c ON c.user_id=e.user_id
   LEFT JOIN rated r ON r.user_id=e.user_id
   LEFT JOIN points p ON p.user_id=e.user_id
  )
  SELECT coalesce(pg_catalog.jsonb_agg(
   pg_catalog.jsonb_build_object(
    'ini',t.ini,'handle',t.handle,'score',t.score,
    'mine',t.user_id=auth.uid()
   ) || CASE WHEN v_metric='pts' THEN pg_catalog.jsonb_build_object('cards',t.cards) ELSE '{}'::jsonb END ORDER BY t.score DESC,t.handle,t.user_id
  ),'[]'::jsonb) INTO v_rows
  FROM (
   SELECT m.user_id,m.ini,m.handle,m.cards,
    CASE v_metric WHEN 'pts' THEN m.pts
     WHEN 'cards' THEN m.cards WHEN 'designs' THEN m.designs
     WHEN 'duplicates' THEN m.duplicates WHEN 'ratings' THEN m.ratings END AS score
   FROM metrics m
   WHERE CASE v_metric WHEN 'pts' THEN m.pts
    WHEN 'cards' THEN m.cards WHEN 'designs' THEN m.designs
    WHEN 'duplicates' THEN m.duplicates WHEN 'ratings' THEN m.ratings END > 0
   ORDER BY score DESC,m.handle,m.user_id
   LIMIT 10
  ) t;
  v_result:=pg_catalog.jsonb_set(v_result,ARRAY[v_metric],v_rows,true);
 END LOOP;
 RETURN v_result;
END;
$function$;
COMMIT;
