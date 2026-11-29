-- 정규화된 저자(`authors`)와 도서-저자 다대다(`book_authors`).
-- `books.authors` text[] 는 트리거로 `book_authors`와 동기화(기존 RPC·검색 유지).

create table if not exists bookfolio.authors (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists authors_name_normalized_unique
  on bookfolio.authors ((lower(trim(btrim(name)))));

comment on table bookfolio.authors is '공유 서지용 저자 마스터 (표시명 기준 정규화)';
comment on column bookfolio.authors.name is '표시용 이름 (앞뒤 공백 제거 권장)';

drop trigger if exists set_authors_updated_at on bookfolio.authors;
create trigger set_authors_updated_at
  before update on bookfolio.authors
  for each row execute procedure bookfolio.set_updated_at();

create table if not exists bookfolio.book_authors (
  book_id uuid not null references bookfolio.books (id) on delete cascade,
  author_id uuid not null references bookfolio.authors (id) on delete restrict,
  position int not null default 0,
  primary key (book_id, author_id)
);

create index if not exists idx_book_authors_author_id on bookfolio.book_authors (author_id);
create index if not exists idx_book_authors_book_id_position on bookfolio.book_authors (book_id, position);

comment on table bookfolio.book_authors is '도서(books)와 저자(authors) 다대다, position은 표시 순서';

-- 저자 확보(이름 정규화 키로 중복 방지)
create or replace function bookfolio.ensure_author(p_name text)
returns uuid
language plpgsql
set search_path = bookfolio
as $$
declare
  v_trim text := trim(btrim(p_name));
  v_id uuid;
begin
  if v_trim = '' then
    return null;
  end if;

  select id into v_id
  from bookfolio.authors
  where lower(trim(btrim(name))) = lower(v_trim)
  limit 1;

  if found then
    return v_id;
  end if;

  begin
    insert into bookfolio.authors (name) values (v_trim) returning id into v_id;
    return v_id;
  exception
    when unique_violation then
      select id into v_id
      from bookfolio.authors
      where lower(trim(btrim(name))) = lower(v_trim)
      limit 1;
      return v_id;
  end;
end;
$$;

-- 도서의 저자 링크 전체 교체 → 트리거가 books.authors 갱신
create or replace function bookfolio.replace_book_author_links(p_book_id uuid, p_names text[])
returns void
language plpgsql
security definer
set search_path = bookfolio
as $$
declare
  i int;
  v_name text;
  v_author_id uuid;
  v_ord int := 0;
  v_seen uuid[] := array[]::uuid[];
begin
  if p_book_id is null then
    return;
  end if;

  delete from bookfolio.book_authors where book_id = p_book_id;

  for i in 1..coalesce(array_length(p_names, 1), 0) loop
    v_name := trim(btrim(p_names[i]));
    if v_name = '' then
      continue;
    end if;

    v_author_id := bookfolio.ensure_author(v_name);
    if v_author_id is null then
      continue;
    end if;

    if v_author_id = any (v_seen) then
      continue;
    end if;
    v_seen := array_append(v_seen, v_author_id);

    insert into bookfolio.book_authors (book_id, author_id, position)
    values (p_book_id, v_author_id, v_ord);
    v_ord := v_ord + 1;
  end loop;
end;
$$;

create or replace function bookfolio.sync_books_authors_from_book_authors()
returns trigger
language plpgsql
set search_path = bookfolio
as $$
declare
  bid uuid;
begin
  if tg_op = 'DELETE' then
    bid := old.book_id;
  else
    bid := new.book_id;
  end if;

  update bookfolio.books
  set authors = coalesce(
    (
      select array_agg(a.name order by ba.position, ba.author_id)
      from bookfolio.book_authors ba
      inner join bookfolio.authors a on a.id = ba.author_id
      where ba.book_id = bid
    ),
    '{}'::text[]
  )
  where id = bid;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_book_authors_sync_books_array on bookfolio.book_authors;
create trigger trg_book_authors_sync_books_array
  after insert or update or delete on bookfolio.book_authors
  for each row execute procedure bookfolio.sync_books_authors_from_book_authors();

create or replace function bookfolio.sync_books_after_author_name_change()
returns trigger
language plpgsql
set search_path = bookfolio
as $$
declare
  r record;
begin
  if tg_op = 'UPDATE' and new.name is not distinct from old.name then
    return new;
  end if;

  for r in
    select distinct ba.book_id as bid
    from bookfolio.book_authors ba
    where ba.author_id = new.id
  loop
    update bookfolio.books b
    set authors = coalesce(
      (
        select array_agg(a.name order by ba2.position, ba2.author_id)
        from bookfolio.book_authors ba2
        inner join bookfolio.authors a on a.id = ba2.author_id
        where ba2.book_id = r.bid
      ),
      '{}'::text[]
    )
    where b.id = r.bid;
  end loop;

  return new;
end;
$$;

drop trigger if exists trg_authors_name_sync_books on bookfolio.authors;
create trigger trg_authors_name_sync_books
  after update of name on bookfolio.authors
  for each row execute procedure bookfolio.sync_books_after_author_name_change();

-- 기존 books.authors 배열에서 마스터·링크 백필
insert into bookfolio.authors (name)
select x.nm
from (
  select distinct trim(btrim(v)) as nm
  from bookfolio.books b
  cross join lateral unnest(coalesce(b.authors, '{}'::text[])) as u(v)
  where trim(btrim(v)) <> ''
) x
where not exists (
  select 1
  from bookfolio.authors a
  where lower(trim(btrim(a.name))) = lower(trim(btrim(x.nm)))
);

insert into bookfolio.book_authors (book_id, author_id, position)
select b.id, au.id, (t.ord - 1)::int
from bookfolio.books b
cross join lateral unnest(coalesce(b.authors, '{}'::text[])) with ordinality as t(name, ord)
inner join bookfolio.authors au on lower(trim(btrim(au.name))) = lower(trim(btrim(t.name)))
where trim(btrim(t.name)) <> ''
on conflict (book_id, author_id) do nothing;

alter table bookfolio.authors enable row level security;
alter table bookfolio.book_authors enable row level security;

drop policy if exists "Authors are authenticated readable" on bookfolio.authors;


drop policy if exists "Book authors are authenticated readable" on bookfolio.book_authors;


revoke all on function bookfolio.ensure_author(text) from public;
grant execute on function bookfolio.ensure_author(text) to service_role;

revoke all on function bookfolio.replace_book_author_links(uuid, text[]) from public;
grant execute on function bookfolio.replace_book_author_links(uuid, text[]) to service_role;
