
-- Reward ownership is server-issued only. No existing collection or pack logic is replaced.
create function private_sync.avatar_reward_milestone(p_have jsonb)
returns integer language sql immutable set search_path='' as $$
with designs(stage,id,legacy) as (values (1,'abuket','abuket'),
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
(2,'zero','zero')),
owned as (select stage,id from designs where exists (
select 1 from unnest(array['b','e','r','f']) v
cross join lateral (values (id||'_'||v),(legacy||'_'||v)) k(key)
where case when jsonb_typeof(p_have->k.key)='number' then (p_have->>k.key)::numeric>0 else false end)),
counts as (select count(*) filter(where stage=1) a,count(*) filter(where stage=2) b from owned)
select case when a=25 and b=25 then 50 when a=25 then 25 else 0 end from counts
$$;
revoke all on function private_sync.avatar_reward_milestone(jsonb) from public,anon,authenticated;

create function private_sync.avatar_reward_step(p_owned text[],p_count integer,p_due boolean,p_highest integer,p_before integer,p_after integer,p_roll double precision)
returns jsonb language plpgsql immutable set search_path='' as $$
declare pending text[]; n integer:=0; granted text; due boolean:=p_due; owned text[]:=p_owned; highest integer:=greatest(p_highest,p_before,p_after);
begin
 select coalesce(array_agg(id order by ord),'{}'::text[]) into pending
 from unnest(array['cd-pirata','memory-card','mando-arcade','token','ranura-25c','crt','cassette','corazon-pixelado']::text[]) with ordinality a(id,ord)
 where ord<=case when greatest(p_highest,p_before)>=50 then 8 when greatest(p_highest,p_before)>=25 then 4 else 0 end and not(id=any(p_owned));
 if cardinality(pending)>0 then
  n:=p_count+1;
  if due or n>=10 then
   granted:=pending[1+floor(p_roll*cardinality(pending))::integer];
   owned:=array_append(owned,granted); n:=0; due:=false;
  end if;
 end if;
 return jsonb_build_object('owned',owned,'count',n,'launchDue',due,'highest',highest,'granted',granted);
end $$;
revoke all on function private_sync.avatar_reward_step(text[],integer,boolean,integer,integer,integer,double precision) from public,anon,authenticated;

create table public.player_avatar_rewards (
 user_id uuid primary key references auth.users(id) on delete cascade,
 owned text[] not null default '{}',
 seen text[] not null default '{}',
 pack_count integer not null default 0 check(pack_count between 0 and 9),
 launch_due boolean not null default false,
 highest integer not null default 0 check(highest in (0,25,50)),
 check(cardinality(owned)<=8 and owned <@ array['cd-pirata','memory-card','mando-arcade','token','ranura-25c','crt','cassette','corazon-pixelado']::text[]),
 check(seen <@ owned)
);
alter table public.player_avatar_rewards enable row level security;
revoke all on public.player_avatar_rewards from public,anon,authenticated;
grant select on public.player_avatar_rewards to authenticated;
grant update(seen) on public.player_avatar_rewards to authenticated;
create policy avatar_rewards_read_own on public.player_avatar_rewards for select to authenticated using ((select auth.uid())=user_id);
create policy avatar_rewards_seen_own on public.player_avatar_rewards for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id and seen <@ owned);
create function public.icmx_ack_avatar_reward(p_avatar text) returns void language sql security invoker set search_path='' as $$
update public.player_avatar_rewards set seen=array_append(seen,p_avatar) where user_id=(select auth.uid()) and p_avatar=any(owned) and not(p_avatar=any(seen))
$$;
revoke all on function public.icmx_ack_avatar_reward(text) from public,anon,authenticated;
grant execute on function public.icmx_ack_avatar_reward(text) to authenticated;

create function private_sync.avatar_reward_on_pack() returns trigger language plpgsql security definer set search_path='' as $$
declare after_have jsonb; before_have jsonb; k text; b integer; a integer; row_state public.player_avatar_rewards%rowtype; nxt jsonb;
begin
 if new.kind not in ('welcome','daily','extra') or not exists(select 1 from auth.users u where u.id=new.user_id and u.is_anonymous is false and u.email_confirmed_at is not null) then return new; end if;
 select state->'data'->'have' into after_have from public.player_snapshots where user_id=new.user_id;
 if after_have is null then return new; end if;
 before_have:=after_have;
 for k in select jsonb_array_elements_text(new.cards) loop
  before_have:=jsonb_set(before_have,array[k],to_jsonb(greatest(0,coalesce((before_have->>k)::integer,0)-1)),true);
 end loop;
 b:=private_sync.avatar_reward_milestone(before_have);
 a:=private_sync.avatar_reward_milestone(after_have);
 if greatest(a,b)=0 and not exists(select 1 from public.player_avatar_rewards where user_id=new.user_id) then return new; end if;
 insert into public.player_avatar_rewards(user_id) values(new.user_id) on conflict(user_id) do nothing;
 select * into row_state from public.player_avatar_rewards where user_id=new.user_id for update;
 nxt:=private_sync.avatar_reward_step(row_state.owned,row_state.pack_count,row_state.launch_due,row_state.highest,b,a,random());
 update public.player_avatar_rewards set owned=array(select jsonb_array_elements_text(nxt->'owned')),pack_count=(nxt->>'count')::integer,launch_due=(nxt->>'launchDue')::boolean,highest=(nxt->>'highest')::integer where user_id=new.user_id;
 return new;
end $$;
revoke all on function private_sync.avatar_reward_on_pack() from public,anon,authenticated;
-- Seed launch exception from actual inventory once, not from future client claims.
insert into public.player_avatar_rewards(user_id,highest,launch_due)
select s.user_id,h.m,true from public.player_snapshots s join auth.users u on u.id=s.user_id
cross join lateral (select private_sync.avatar_reward_milestone(s.state->'data'->'have') m) h
where u.is_anonymous is false and u.email_confirmed_at is not null and h.m>=25 on conflict(user_id) do nothing;
create trigger icmx_avatar_reward_after_pack after insert on private_sync.pack_issues for each row execute function private_sync.avatar_reward_on_pack();

-- Dry-run assertions (run inside rollback transaction):

do $test$
declare r jsonb; owned text[]:='{}'; n int:=0; due boolean:=true; h int:=50; wins int[]:='{}'; i int; have25 jsonb; have50 jsonb;
begin
 have25:=(select jsonb_object_agg(k||'_b',1) from unnest(array['abuket','arcade','asteroids','aku','collector','continue','controls','gameover','gamepop','gatosamurai','bitwars','humangamer','hyrule','ochentas','kame','mainstream','mapa','n64','nerv','samus','blooper','snes','sonic','sv001','x']) k);
 have50:=have25||(select jsonb_object_agg(k||'_e',1) from unnest(array['blowme','fatman','challenger','chocarreros','zodiac','futbolito','virtual','triforce','hipstermario','poketaco','levelup','linkfloyd','mrkarate','neo','nowloading','omkami','oneplayer','pikaball','pizzcipher','polystation','robogodin','thankyou','tokyo3','wirimask','zero']) k);
 if private_sync.avatar_reward_milestone(have25-'x_b')<>0 or private_sync.avatar_reward_milestone(have25)<>25 or private_sync.avatar_reward_milestone(have50)<>50 then raise exception 'milestones'; end if;
 if private_sync.avatar_reward_milestone((have25-'ochentas_b')||'{"invader_f":1}'::jsonb)<>25 then raise exception 'legacy'; end if;
 for i in 1..81 loop
 r:=private_sync.avatar_reward_step(owned,n,due,h,50,50,0.0);
 if r->>'granted' is not null then wins:=array_append(wins,i); end if;
 owned:=array(select jsonb_array_elements_text(r->'owned'));n:=(r->>'count')::int;due:=(r->>'launchDue')::bool;h:=(r->>'highest')::int;
 end loop;
 if wins<>array[1,11,21,31,41,51,61,71] or cardinality(owned)<>8 or n<>0 then raise exception 'schedule: % %',wins,r; end if;
 r:=private_sync.avatar_reward_step('{}',0,false,0,0,25,0.0);
 if r->>'granted' is not null or (r->>'count')::int<>0 or (r->>'highest')::int<>25 then raise exception 'crossing'; end if;
 if has_column_privilege('authenticated','public.player_avatar_rewards','owned','UPDATE') or has_table_privilege('anon','public.player_avatar_rewards','SELECT') or not has_column_privilege('authenticated','public.player_avatar_rewards','seen','UPDATE') then raise exception 'ACL'; end if;
end $test$;
