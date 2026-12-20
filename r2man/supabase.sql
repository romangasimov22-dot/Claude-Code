-- R2MAN: таблиці й правила доступу для Supabase.
-- Supabase → SQL Editor → New query → встав увесь файл → Run. Запускати можна повторно.
-- Наприкінці файлу впиши email-и людей, яким дозволено працювати в CRM.

create table if not exists products (
  id         int primary key,
  pos        int not null default 0,            -- порядок на сайті
  data       jsonb not null,                    -- те, що бачить сайт
  private    jsonb not null default '{}'::jsonb, -- лише для CRM (постачальник)
  updated_at timestamptz not null default now()
);
create table if not exists orders (
  id         text primary key,
  data       jsonb not null,
  created_at timestamptz not null default now()
);
create table if not exists kv (key text primary key, value jsonb);      -- settings, suppliers
create table if not exists staff (email text primary key);              -- хто має доступ до CRM

-- замовлення з сайту: обмеження, щоб не можна було засипати базу сміттям
alter table orders drop constraint if exists orders_size;
alter table orders add constraint orders_size check (length(id) between 3 and 40 and pg_column_size(data) < 20000);

create or replace function is_staff() returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from staff where lower(email) = lower(auth.jwt() ->> 'email')) $$;

alter table products enable row level security;
alter table orders   enable row level security;
alter table kv       enable row level security;
alter table staff    enable row level security;

drop policy if exists "shop reads products" on products;
drop policy if exists "staff edits products" on products;
drop policy if exists "shop creates orders" on orders;
drop policy if exists "staff manages orders" on orders;
drop policy if exists "shop reads settings" on kv;
drop policy if exists "staff manages kv" on kv;
drop policy if exists "staff sees self" on staff;

-- сайт (будь-хто): читає товари й налаштування, створює замовлення, але не бачить чужих замовлень
create policy "shop reads products" on products for select to anon using (true);
create policy "shop reads settings" on kv for select to anon using (key = 'settings');
create policy "shop creates orders" on orders for insert to anon, authenticated with check (true);
-- CRM: усе — лише людям зі списку staff
create policy "staff edits products" on products for all to authenticated using (is_staff()) with check (is_staff());
create policy "staff manages orders" on orders for all to authenticated using (is_staff()) with check (is_staff());
create policy "staff manages kv" on kv for all to authenticated using (is_staff()) with check (is_staff());
create policy "staff sees self" on staff for select to authenticated using (lower(email) = lower(auth.jwt() ->> 'email'));

-- нові проєкти Supabase не відкривають таблиці самі: даємо доступ явно (що саме можна — вирішують правила вище)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on products, orders, kv to authenticated;
grant select on staff to authenticated;
grant insert on orders to anon;
grant select on kv to anon;
-- колонка private (постачальники) прихована від відвідувачів сайту
revoke select on products from anon;
grant select (id, pos, data, updated_at) on products to anon;

-- чат клієнт ↔ менеджер. Клієнт знає лише uuid своєї розмови й читає її через chat_read
create table if not exists chat (
  id         bigserial primary key,
  thread     uuid not null,
  staff      boolean not null default false,  -- true — відповів менеджер
  name       text not null default '',
  body       text not null,
  created_at timestamptz not null default now()
);
create index if not exists chat_thread_idx on chat (thread, id);
alter table chat add column if not exists login text not null default '';  -- акаунт на сайті, якщо клієнт увійшов
alter table chat add column if not exists phone text not null default '';
alter table chat drop constraint if exists chat_size;
alter table chat add constraint chat_size check (length(body) between 1 and 2000 and length(name) <= 60 and length(login) <= 40 and length(phone) <= 20);
alter table chat enable row level security;
drop policy if exists "client writes chat" on chat;
drop policy if exists "staff manages chat" on chat;
create policy "client writes chat" on chat for insert to anon, authenticated with check (staff = false);
create policy "staff manages chat" on chat for all to authenticated using (is_staff()) with check (is_staff());
create or replace function chat_read(t uuid, after bigint default 0) returns setof chat
  language sql stable security definer set search_path = public as
$$ select * from chat where thread = t and id > after order by id limit 500 $$;
grant insert on chat to anon;
grant select, insert, update, delete on chat to authenticated;
grant usage on sequence chat_id_seq to anon, authenticated;
grant execute on function chat_read(uuid, bigint) to anon, authenticated;

-- акаунти покупців із сайту (без паролів), щоб CRM бачила всіх зареєстрованих.
-- token — секрет акаунта в браузері покупця: без нього чужий профіль не перезаписати
create table if not exists customers (
  login      text primary key,
  token      uuid not null,
  data       jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table customers enable row level security;
drop policy if exists "staff reads customers" on customers;
create policy "staff reads customers" on customers for select to authenticated using (is_staff());
revoke all on customers from anon;
grant select on customers to authenticated;
create or replace function customer_save(l text, tok uuid, d jsonb) returns void
  language plpgsql security definer set search_path = public as
$$ begin
  if length(l) not between 1 and 40 or pg_column_size(d) > 4000 then raise exception 'customer too big'; end if;
  insert into customers (login, token, data) values (l, tok, d)
  on conflict (login) do update set data = excluded.data, updated_at = now() where customers.token = excluded.token;
end $$;
grant execute on function customer_save(text, uuid, jsonb) to anon, authenticated;

-- ↓↓↓ впиши свій email і email-и помічників (ті самі, що в Authentication → Users)
insert into staff (email) values
  ('твій@email.com')
on conflict do nothing;

-- ---------- сховище фото товарів (публічне читання, завантажує лише персонал) ----------
insert into storage.buckets (id, name, public) values ('photos', 'photos', true) on conflict (id) do update set public = true;
drop policy if exists "staff uploads photos" on storage.objects;
drop policy if exists "staff changes photos" on storage.objects;
drop policy if exists "staff deletes photos" on storage.objects;
create policy "staff uploads photos" on storage.objects for insert to authenticated with check (bucket_id = 'photos' and is_staff());
create policy "staff changes photos" on storage.objects for update to authenticated using (bucket_id = 'photos' and is_staff());
create policy "staff deletes photos" on storage.objects for delete to authenticated using (bucket_id = 'photos' and is_staff());

-- ---------- блокування й видалення акаунтів з CRM ----------
alter table customers add column if not exists blocked boolean not null default false;
-- видалений акаунт: лише логін і токен пристрою (без особистих даних), щоб сайт не створив його знову
create table if not exists customers_gone (login text not null, token uuid not null, primary key (login, token));
alter table customers_gone enable row level security;
revoke all on customers_gone from anon, authenticated;
drop function if exists customer_save(text, uuid, jsonb);
create or replace function customer_save(l text, tok uuid, d jsonb) returns text language plpgsql security definer set search_path = public as $$
declare st text;
begin
  if length(l) not between 1 and 40 or pg_column_size(d) > 4000 then raise exception 'customer too big'; end if;
  if exists (select 1 from customers_gone g where g.login = l and g.token = tok) then return 'gone'; end if;
  insert into customers (login, token, data) values (l, tok, d)
  on conflict (login) do update set data = excluded.data, updated_at = now() where customers.token = excluded.token;
  select case when c.token <> tok then 'other' when c.blocked then 'blocked' else 'ok' end into st from customers c where c.login = l;
  return coalesce(st, 'ok');
end $$;
grant execute on function customer_save(text, uuid, jsonb) to anon, authenticated;
create or replace function customer_block(l text, b boolean) returns void language plpgsql security definer set search_path = public as $$
begin if not is_staff() then raise exception 'not staff'; end if; update customers set blocked = b where login = l; end $$;
create or replace function customer_delete(l text) returns void language plpgsql security definer set search_path = public as $$
begin if not is_staff() then raise exception 'not staff'; end if;
  insert into customers_gone (login, token) select login, token from customers where login = l on conflict do nothing;
  delete from customers where login = l; end $$;
revoke execute on function customer_block(text, boolean), customer_delete(text) from public, anon;
grant execute on function customer_block(text, boolean), customer_delete(text) to authenticated;
-- ---------- захист від спаму: ліміт замовлень і повідомлень з сайту ----------
-- Покупець не може підставити свою дату (дату ставить база), а боти не завалять базу тисячами записів.
create index if not exists orders_created_idx on orders (created_at);
create index if not exists chat_created_idx on chat (created_at);
create or replace function shop_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if is_staff() then return new; end if;
  new.created_at := now();
  if tg_table_name = 'orders' then
    select count(*) into n from orders where created_at > now() - interval '10 minutes';
    if n >= 30 then raise exception 'Забагато замовлень, спробуй за кілька хвилин'; end if;
    -- заблокований у CRM не замовить ні з акаунта, ні як гість з тим самим телефоном
    if exists (select 1 from customers c where c.blocked and (c.login = new.data->>'user'
        or (length(right(regexp_replace(coalesce(c.data->>'phone', ''), '\D', '', 'g'), 9)) = 9
            and right(regexp_replace(coalesce(c.data->>'phone', ''), '\D', '', 'g'), 9) = right(regexp_replace(coalesce(new.data->'customer'->>'phone', ''), '\D', '', 'g'), 9)))) then
      raise exception 'account blocked';
    end if;
  else
    select count(*) into n from chat where created_at > now() - interval '1 minute' and not staff;
    if n >= 40 then raise exception 'Забагато повідомлень, спробуй за хвилину'; end if;
  end if;
  return new;
end $$;
drop trigger if exists orders_guard on orders;
create trigger orders_guard before insert on orders for each row execute function shop_guard();
drop trigger if exists chat_guard on chat;
create trigger chat_guard before insert on chat for each row execute function shop_guard();
