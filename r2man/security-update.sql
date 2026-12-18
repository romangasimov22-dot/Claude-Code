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
