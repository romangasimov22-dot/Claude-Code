-- Реферальна програма: скільки знижок «за друга» є в клієнта. Запусти один раз у Supabase → SQL Editor (після supabase.sql).
-- Знижка з'являється, коли менеджер підтвердив замовлення друга (Підтверджено / Відправлено / Виконано),
-- і витрачається замовленням самого клієнта (refUse — скільки знижок використано; скасоване замовлення їх повертає).
create or replace function ref_bonus(l text) returns int language sql stable security definer set search_path = public as $$
  select greatest(0,
    (select count(*) from orders where lower(data->>'ref') = lower(l) and data->>'status' in ('Підтверджено', 'Відправлено', 'Виконано'))::int
    - coalesce((select sum((data->>'refUse')::int) from orders where lower(data->>'user') = lower(l) and coalesce(data->>'status', 'Нове') <> 'Скасовано' and data->>'refUse' ~ '^[0-9]+$'), 0)::int)
$$;
grant execute on function ref_bonus(text) to anon, authenticated;
