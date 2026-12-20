-- 0030: kanarya, sarı renk ve yeni aksesuarlar (zeynep, 2026-12-20).
--
-- * New species: canary (kanarya); new colour: yellow (sarı).
-- * The accessory catalogue grows from 11 to 31 pieces (same rules: most
--   open with total points; seasonal ones only in their months and only for
--   the top 3 of this or last month). Existing pieces keep their thresholds.
--   src/lib/pets.ts mirrors the catalogue; tests/pets.test.mjs checks it.

alter table public.pets drop constraint pets_species_check;
alter table public.pets add constraint pets_species_check
  check (species in ('cat', 'dog', 'rabbit', 'fox', 'penguin', 'canary'));
alter table public.pets drop constraint pets_color_check;
alter table public.pets add constraint pets_color_check
  check (color in ('orange', 'gray', 'black', 'white', 'brown', 'cream', 'yellow'));

insert into public.pet_accessories (id, name, slot, min_points, season_months, sort) values
  ('bow', 'Fiyonk', 'head', 25, null, 1),
  ('roundglasses', 'Yuvarlak gözlük', 'eyes', 30, null, 2),
  ('partyhat', 'Parti şapkası', 'head', 40, null, 3),
  ('bandana', 'Bandana', 'neck', 50, null, 4),
  ('bowtie', 'Papyon', 'neck', 60, null, 5),
  ('headphones', 'Kulaklık', 'head', 75, null, 6),
  ('backpack', 'Sırt çantası', 'back', 80, null, 7),
  ('tie', 'Kravat', 'neck', 90, null, 8),
  ('sunglasses', 'Güneş gözlüğü', 'eyes', 100, null, 9),
  ('cap', 'HSD şapkası', 'head', 120, null, 10),
  ('beanie', 'Bere', 'head', 200, null, 11),
  ('heartglasses', 'Kalpli gözlük', 'eyes', 200, null, 12),
  ('tophat', 'Silindir şapka', 'head', 250, null, 13),
  ('medal', 'Altın madalya', 'neck', 250, null, 14),
  ('wizard', 'Büyücü şapkası', 'head', 300, null, 15),
  ('cape', 'Pelerin', 'back', 350, null, 16),
  ('vrgoggles', 'VR gözlüğü', 'eyes', 400, null, 17),
  ('crown', 'Taç', 'head', 500, null, 18),
  ('wings', 'Melek kanatları', 'back', 600, null, 19),
  ('halo', 'Hale', 'head', 750, null, 20),
  ('newyear', 'Yılbaşı şapkası', 'head', 0, '{12,1}', 21),
  ('scarf', 'Kış atkısı', 'neck', 0, '{12,1,2}', 22),
  ('earmuffs', 'Peluş kulaklık', 'head', 0, '{12,1,2}', 23),
  ('heartballoon', 'Kalp balon', 'back', 0, '{2}', 24),
  ('flowers', 'Çiçek tacı', 'head', 0, '{3,4,5}', 25),
  ('butterfly', 'Kelebek', 'back', 0, '{4,5}', 26),
  ('strawhat', 'Hasır şapka', 'head', 0, '{6,7,8}', 27),
  ('floatie', 'Deniz simidi', 'neck', 0, '{6,7,8}', 28),
  ('gradcap', 'Sonbahar kepi', 'head', 0, '{9,10,11}', 29),
  ('leafscarf', 'Yaprak atkı', 'neck', 0, '{9,10,11}', 30),
  ('pumpkin', 'Balkabağı şapka', 'head', 0, '{10}', 31)
on conflict (id) do update
  set name = excluded.name, slot = excluded.slot, min_points = excluded.min_points,
      season_months = excluded.season_months, sort = excluded.sort;

-- Same as the 0025 version with the new species and colour.
create or replace function public.pet_adopt(p_species text, p_name text, p_color text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_access() then
    raise exception 'NOT_ALLOWED';
  end if;
  if p_species not in ('cat', 'dog', 'rabbit', 'fox', 'penguin', 'canary') then
    raise exception 'INVALID_SPECIES';
  end if;
  if length(trim(coalesce(p_name, ''))) not between 1 and 20 then
    raise exception 'INVALID_PET_NAME';
  end if;
  if p_color not in ('orange', 'gray', 'black', 'white', 'brown', 'cream', 'yellow') then
    raise exception 'INVALID_COLOR';
  end if;
  insert into public.pets (user_id, species, name, color, fed_at, played_at)
  values (auth.uid(), p_species, trim(p_name), p_color, now(), now())
  on conflict (user_id) do update
    set species = excluded.species, name = excluded.name, color = excluded.color, updated_at = now();
end;
$$;
