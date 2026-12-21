-- Korrektur: Spirituosen-Einträge über 10 cl (z. B. Vodka-Sprite) werden zu Cocktail
-- und bekommen die richtigen Punkte (Bezug 300 ml). Zu hohe Punkte werden gesenkt,
-- niedrigere Punkte bleiben. Unten siehst du die geänderten Zeilen.
-- Darf mehrfach laufen (beim zweiten Mal ändert sich nichts mehr).
with fix as (
  select id,
         round(abv * volume_ml / (5 * 300.0), 1) as base,
         round(coalesce(streak_x, 1.0) * 10)::integer as mt
  from public.drinks
  where category = 'spirituose' and volume_ml > 100
), calc as (
  select id, case when mt > 10 then (((round(base * 10)::integer * mt) + 5) / 10) / 10.0 else base end as new_raw
  from fix
)
update public.drinks d
set category = 'cocktail',
    points_raw = c.new_raw,
    points = least(d.points, c.new_raw)
from calc c
where d.id = c.id
returning d.name, d.volume_ml, d.abv, d.points_raw as neue_punkte_roh, d.points as neue_punkte;
