-- Відгуки клієнтів. Запусти один раз у Supabase → SQL Editor (після supabase.sql).
-- Клієнт пише відгук із сайту, він потрапляє на перевірку; на сайті видно лише схвалені в CRM.
create table if not exists reviews (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  name text not null,
  stars int not null,
  body text not null,
  approved boolean not null default false,
  constraint reviews_check check (stars between 1 and 5 and length(name) between 1 and 60 and length(body) between 3 and 1000)
);
create index if not exists reviews_created_idx on reviews (created_at);
alter table reviews enable row level security;
drop policy if exists "shop reads reviews" on reviews;
drop policy if exists "client writes review" on reviews;
drop policy if exists "staff manages reviews" on reviews;
create policy "shop reads reviews" on reviews for select to anon using (approved);
create policy "client writes review" on reviews for insert to anon with check (approved = false);
create policy "staff manages reviews" on reviews for all to authenticated using (is_staff()) with check (is_staff());
grant select on reviews to anon;
grant insert (name, stars, body) on reviews to anon;
grant select, insert, update, delete on reviews to authenticated;
grant usage on sequence reviews_id_seq to anon, authenticated;

-- захист від спаму: дату ставить база, не більше 20 відгуків за 10 хвилин
create or replace function review_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if is_staff() then return new; end if;
  new.created_at := now(); new.approved := false;
  select count(*) into n from reviews where created_at > now() - interval '10 minutes';
  if n >= 20 then raise exception 'Забагато відгуків, спробуй за кілька хвилин'; end if;
  return new;
end $$;
drop trigger if exists reviews_guard on reviews;
create trigger reviews_guard before insert on reviews for each row execute function review_guard();
