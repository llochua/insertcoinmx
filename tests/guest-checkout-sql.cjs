// Disposable PostgreSQL via PGlite. Never points at Supabase.
const {PGlite}=require('@electric-sql/pglite');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const guest='11111111-1111-4111-8111-111111111111',registered='22222222-2222-4222-8222-222222222222',unknown='33333333-3333-4333-8333-333333333333',partial='44444444-4444-4444-8444-444444444444',fresh='55555555-5555-4555-8555-555555555555';
(async()=>{const db=new PGlite();const exec=s=>db.exec(s);const one=async(s,p=[])=>Object.values((await db.query(s,p)).rows[0])[0];try{
 await exec(`
 CREATE ROLE anon; CREATE ROLE authenticated;
 CREATE SCHEMA auth; CREATE SCHEMA private_sync;
 CREATE TABLE auth.users(id uuid PRIMARY KEY, is_anonymous boolean, email_confirmed_at timestamptz, encrypted_password text, raw_user_meta_data jsonb DEFAULT '{}');
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 CREATE TABLE private_sync.guest_public_identities(user_id uuid PRIMARY KEY);
 CREATE TABLE private_sync.pack_issues(user_id uuid,pack_id uuid DEFAULT gen_random_uuid(),kind text,cards jsonb DEFAULT '[]',created_at timestamptz DEFAULT now());
 CREATE TABLE private_sync.bonus_config(singleton boolean,enabled boolean,odds jsonb,wait_hours integer,free_enabled boolean,free_one_in integer,free_min_cards integer,free_cap integer,free_days integer,free_every_days integer,free_starts_at timestamptz,free_ends_at timestamptz);
 CREATE TABLE private_sync.bonus_cards(id uuid DEFAULT gen_random_uuid(),user_id uuid,pct int,pack_id uuid,expires_at timestamptz,ended_at timestamptz);
 CREATE TABLE private_sync.bonus_free_cards(id uuid,user_id uuid,pack_id uuid,expires_at timestamptz,ended_at timestamptz,ended_reason text);
 CREATE TABLE private_sync.bonus_free_excluded(user_id uuid);
 CREATE TABLE private_sync.progress(user_id uuid PRIMARY KEY,designs int,first_block boolean,cards int);
 CREATE FUNCTION private_sync.bonus_registered(uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT EXISTS(SELECT 1 FROM auth.users u WHERE u.id=$1 AND u.email_confirmed_at IS NOT NULL AND NOT coalesce(u.is_anonymous,false)) $$;
 CREATE FUNCTION private_sync.bonus_progress(uuid,jsonb,OUT designs integer,OUT first_block boolean,OUT cards integer) RETURNS record LANGUAGE sql STABLE AS $$ SELECT p.designs,p.first_block,p.cards FROM private_sync.progress p WHERE user_id=$1 $$;
 CREATE FUNCTION private_sync.bonus_current_v25(uuid) RETURNS jsonb LANGUAGE sql AS $$ SELECT '{"state":"none"}'::jsonb $$;
 CREATE FUNCTION private_sync.bonus_bridge_v25(uuid,uuid,jsonb DEFAULT NULL) RETURNS jsonb LANGUAGE sql AS $$ SELECT '{"state":"free"}'::jsonb $$;
 CREATE FUNCTION private_sync.bonus_apply_replacement_v25(private_sync.bonus_cards,jsonb) RETURNS void LANGUAGE plpgsql AS $$ BEGIN RETURN; END $$;
 CREATE FUNCTION private_sync.bonus_free_bridge(text,jsonb) RETURNS jsonb LANGUAGE sql AS $$ SELECT '{"ok":true}'::jsonb $$;
 `);
 const sqlFile=path.join(__dirname,'../supabase/sql/guest_checkout_bonus_legal_20261226_STAGED.sql');
 await exec(fs.readFileSync(sqlFile,'utf8'));
 await exec(`
 CREATE TRIGGER qa_bonus AFTER INSERT ON private_sync.pack_issues FOR EACH ROW EXECUTE FUNCTION private_sync.bonus_on_pack();
 CREATE TRIGGER qa_free AFTER INSERT ON private_sync.pack_issues FOR EACH ROW EXECUTE FUNCTION private_sync.bonus_free_on_pack();
 INSERT INTO auth.users(id,is_anonymous,email_confirmed_at,encrypted_password) VALUES ('${guest}',true,NULL,NULL),('${registered}',false,now(),'synthetic-hash'),('${unknown}',true,NULL,NULL),('${partial}',false,now(),''),('${fresh}',true,NULL,NULL);
 INSERT INTO private_sync.guest_public_identities VALUES ('${guest}'),('${fresh}');
 INSERT INTO private_sync.progress VALUES ('${guest}',50,true,150),('${registered}',50,true,150),('${unknown}',50,true,150),('${partial}',50,true,150),('${fresh}',50,true,150);
 -- Force a deterministic draw solely in fixture; deployed odds must not be altered.
 INSERT INTO private_sync.bonus_config VALUES(true,true,'[[0,1,null,null],[25,1,null,null],[50,1,null,null]]',12,true,1,150,6,7,1,now()-interval '1 day',now()+interval '1 day');
 INSERT INTO private_sync.pack_issues(user_id,kind,created_at) SELECT id,'welcome',now()-interval '13 hours' FROM auth.users WHERE id<>'${fresh}';
 INSERT INTO private_sync.pack_issues(user_id,kind) SELECT id,'daily' FROM auth.users;
 `);
 assert.equal(await one("SELECT count(*)::int FROM private_sync.bonus_cards WHERE user_id=$1",[guest]),1);
 assert.equal(await one("SELECT count(*)::int FROM private_sync.bonus_cards WHERE user_id=$1",[registered]),1);
 assert.equal(await one("SELECT count(*)::int FROM private_sync.bonus_cards WHERE user_id=$1",[unknown]),0);
 assert.equal(await one("SELECT count(*)::int FROM private_sync.bonus_cards WHERE user_id=$1",[fresh]),0);
 assert.equal(await one("SELECT count(*)::int FROM private_sync.bonus_free_cards"),1);
 assert.equal(await one("SELECT user_id::text FROM private_sync.bonus_free_cards"),registered);
 assert.equal(await one("SELECT has_function_privilege('anon','public.icmx_shop_buyer_kind()','EXECUTE')"),false);
 assert.equal(await one("SELECT has_function_privilege('authenticated','public.icmx_shop_buyer_kind()','EXECUTE')"),true);
 assert.equal(await one("SELECT has_table_privilege('authenticated','private_sync.account_legal_acceptances','INSERT')"),false);
 for(const [id,expected] of [[guest,'guest'],[registered,'registered'],[unknown,null],[partial,null]]){
  await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)",[id]);
  assert.equal(await one('SELECT public.icmx_shop_buyer_kind()'),expected);
  const free=await one('SELECT public.icmx_my_free()');assert.equal(free?.pct??null,id===registered?100:null);
 }
 await db.query("UPDATE auth.users SET raw_user_meta_data='{\"icmx_legal_version\":\"2026-12-26\"}' WHERE id=$1",[guest]);
 await db.query("UPDATE auth.users SET raw_user_meta_data='{\"icmx_legal_version\":\"2026-12-26\"}' WHERE id=$1",[guest]);
 assert.equal(await one("SELECT count(*)::int FROM private_sync.account_legal_acceptances WHERE user_id=$1",[guest]),1);
 await db.query("UPDATE auth.users SET is_anonymous=false,email_confirmed_at=now(),encrypted_password='synthetic-hash' WHERE id=$1",[guest]);
 await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)",[guest]);
 assert.equal(await one('SELECT public.icmx_shop_buyer_kind()'),'registered');
 assert.equal(await one("SELECT count(*)::int FROM private_sync.bonus_cards WHERE user_id=$1",[guest]),1);
 console.log('PASS: guest and registered BONUS, invalid/fresh guests rejected, Gratis only complete registered, own identity and access control, legal version recorded once, same UID conversion.');
 }finally{await db.close()}})().catch(e=>{console.error(e);process.exitCode=1});
