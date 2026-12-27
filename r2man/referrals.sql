-- Акції для покупців з акаунтом. Запусти в Supabase → SQL Editor (після supabase.sql). Можна запускати повторно.
-- 1) «Приведи друга» — одноразова: коли менеджер підтвердив замовлення друга (Підтверджено / Відправлено / Виконано),
--    той, хто привів, отримує ОДНУ знижку; її витрачає його власне замовлення (refUse). Скасоване замовлення повертає знижку.
create or replace function ref_bonus(l text) returns int language sql stable security definer set search_path = public as $$
  select greatest(0,
    least(1, (select count(*) from orders where lower(data->>'ref') = lower(l) and data->>'status' in ('Підтверджено', 'Відправлено', 'Виконано')))::int
    - coalesce((select sum((data->>'refUse')::int) from orders where lower(data->>'user') = lower(l) and coalesce(data->>'status', 'Нове') not in ('Скасовано', 'Відмова') and data->>'refUse' ~ '^[0-9]+$'), 0)::int)
$$;
grant execute on function ref_bonus(text) to anon, authenticated;
-- 2) Кожне N-те замовлення зі знижкою: скільки нескасованих замовлень уже зробив акаунт
create or replace function order_count(l text) returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from orders where lower(data->>'user') = lower(l) and coalesce(data->>'status', 'Нове') not in ('Скасовано', 'Відмова')
$$;
grant execute on function order_count(text) to anon, authenticated;
