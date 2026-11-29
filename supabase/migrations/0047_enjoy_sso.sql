-- Bookfolio IDs remain the owners of business data. Central identity is an explicit mapping.
create table bookfolio.bookfolio_sso_accounts (
 central_account_id uuid primary key,
 app_user_id uuid not null unique references bookfolio.app_users(id) on delete cascade,
 created_at timestamptz not null default now()
);
create table bookfolio.bookfolio_sso_subjects (
 subject uuid primary key,
 app_user_id uuid not null references bookfolio.app_users(id) on delete cascade
);
create table bookfolio.bookfolio_sso_sessions (
 id uuid primary key default gen_random_uuid(),
 app_user_id uuid references bookfolio.app_users(id) on delete cascade,
 central_account_id uuid not null,
 subject uuid not null,
 client_id text not null,
 credentials text not null,
 revoked_at timestamptz,
 refresh_lock_until timestamptz,
 link_attempts integer not null default 0,
 created_at timestamptz not null default now()
);
alter table bookfolio.bookfolio_sso_accounts enable row level security;
alter table bookfolio.bookfolio_sso_subjects enable row level security;
alter table bookfolio.bookfolio_sso_sessions enable row level security;
revoke all on bookfolio.bookfolio_sso_accounts,bookfolio.bookfolio_sso_subjects,bookfolio.bookfolio_sso_sessions from anon,authenticated;
grant all on bookfolio.bookfolio_sso_accounts,bookfolio.bookfolio_sso_subjects,bookfolio.bookfolio_sso_sessions to service_role;

-- All mapping changes serialize; matching email alone never grants access to an old account.
create function bookfolio.bookfolio_resolve_sso(p_account uuid,p_subject uuid,p_email text,p_name text,p_image text,p_proven_user uuid default null)
returns uuid language plpgsql security definer set search_path=bookfolio,pg_temp as $$
declare v_user uuid; v_alias uuid; v_existing uuid;
begin
 perform pg_advisory_xact_lock(182731,47);
 select app_user_id into v_user from bookfolio_sso_accounts where central_account_id=p_account;
 select app_user_id into v_alias from bookfolio_sso_subjects where subject=p_subject;
 if v_user is not null and v_alias is not null and v_user<>v_alias then raise exception 'SSO_ACCOUNT_CONFLICT'; end if;
 v_user:=coalesce(v_user,v_alias);
 if v_user is null and p_proven_user is not null then
  if exists(select 1 from bookfolio_sso_accounts where app_user_id=p_proven_user and central_account_id<>p_account) then raise exception 'SSO_ACCOUNT_CONFLICT'; end if;
  v_user:=p_proven_user;
 end if;
 if v_user is null then
  select id into v_existing from app_users where lower(email)=lower(p_email);
  if v_existing is not null then return null; end if;
  insert into app_users(email,name,image,email_verified) values(lower(p_email),p_name,p_image,now()) returning id into v_user;
 end if;
 insert into bookfolio_sso_accounts(central_account_id,app_user_id) values(p_account,v_user)
 on conflict(central_account_id) do nothing;
 -- A canonical merge may change account ID while keeping the same provider subject.
 -- A unique local-ID collision is intentionally rejected for operator review.
 insert into bookfolio_sso_subjects(subject,app_user_id) values(p_subject,v_user) on conflict(subject) do nothing;
 update app_users set name=p_name,image=p_image where id=v_user;
 insert into app_profiles(id,display_name,avatar_url) values(v_user,p_name,p_image)
 on conflict(id) do update set display_name=excluded.display_name,avatar_url=excluded.avatar_url;
 return v_user;
end $$;
revoke all on function bookfolio.bookfolio_resolve_sso(uuid,uuid,text,text,text,uuid) from public,anon,authenticated;
grant execute on function bookfolio.bookfolio_resolve_sso(uuid,uuid,text,text,text,uuid) to service_role;

create function bookfolio.bookfolio_sso_link_attempt(p_session uuid) returns boolean
language sql security definer set search_path=bookfolio,pg_temp as $$
 update bookfolio_sso_sessions set link_attempts=link_attempts+1
 where id=p_session and revoked_at is null and app_user_id is null and link_attempts<5 and created_at>now()-interval '10 minutes'
 returning true;
$$;
revoke all on function bookfolio.bookfolio_sso_link_attempt(uuid) from public,anon,authenticated;
grant execute on function bookfolio.bookfolio_sso_link_attempt(uuid) to service_role;

-- Shared-project isolation: API users cannot access business data directly.
revoke all on schema bookfolio from public,anon,authenticated;
revoke all on all tables in schema bookfolio from public,anon,authenticated;
revoke all on all sequences in schema bookfolio from public,anon,authenticated;
revoke all on all functions in schema bookfolio from public,anon,authenticated;
grant usage on schema bookfolio to service_role;
grant all on all tables in schema bookfolio to service_role;
grant all on all sequences in schema bookfolio to service_role;
grant execute on all functions in schema bookfolio to service_role;
alter default privileges in schema bookfolio revoke execute on functions from public;
