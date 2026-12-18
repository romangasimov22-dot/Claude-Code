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
