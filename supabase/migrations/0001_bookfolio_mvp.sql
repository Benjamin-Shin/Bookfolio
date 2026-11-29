create schema if not exists bookfolio;
set local search_path=bookfolio,extensions,pg_catalog;
create extension if not exists pgcrypto;

create table if not exists bookfolio.profiles (
  id uuid primary key,
  email text not null unique,
  display_name text,
  avatar_url text,
  created_at timestamptz not null default now()
);

create table if not exists bookfolio.books (
  id uuid primary key default gen_random_uuid(),
  isbn text unique,
  title text not null,
  authors text[] not null default '{}',
  publisher text,
  published_date text,
  cover_url text,
  description text,
  source text not null default 'manual',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists bookfolio.user_books (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  book_id uuid references bookfolio.books(id) on delete set null,
  isbn text,
  title text not null,
  authors text[] not null default '{}',
  format text not null check (format in ('paper', 'ebook')),
  reading_status text not null default 'unread' check (reading_status in ('unread', 'reading', 'completed', 'paused', 'dropped')),
  rating int check (rating between 1 and 5),
  memo text,
  cover_url text,
  publisher text,
  published_date text,
  description text,
  is_owned boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_user_books_user_id on bookfolio.user_books(user_id);
create index if not exists idx_user_books_status on bookfolio.user_books(user_id, reading_status);
create index if not exists idx_user_books_format on bookfolio.user_books(user_id, format);

-- Central Auth is managed by EnjoySSO. Do not install an auth.users trigger.
create or replace function bookfolio.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_books_updated_at on bookfolio.books;
create trigger set_books_updated_at
  before update on bookfolio.books
  for each row execute procedure bookfolio.set_updated_at();

drop trigger if exists set_user_books_updated_at on bookfolio.user_books;
create trigger set_user_books_updated_at
  before update on bookfolio.user_books
  for each row execute procedure bookfolio.set_updated_at();

alter table bookfolio.profiles enable row level security;
alter table bookfolio.user_books enable row level security;
alter table bookfolio.books enable row level security;

drop policy if exists "Profiles are viewable by owner" on bookfolio.profiles;


drop policy if exists "Profiles are updateable by owner" on bookfolio.profiles;


drop policy if exists "User books are owner readable" on bookfolio.user_books;


drop policy if exists "User books are owner writable" on bookfolio.user_books;


drop policy if exists "Books are authenticated readable" on bookfolio.books;


