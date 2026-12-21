-- 0032: ahtapot (zeynep, 2026-12-21). New species: octopus.

alter table public.pets drop constraint pets_species_check;
alter table public.pets add constraint pets_species_check
  check (species in ('cat', 'dog', 'rabbit', 'fox', 'penguin', 'canary', 'owl', 'octopus'));

-- Same as the 0031 version with the octopus.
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
  if p_species not in ('cat', 'dog', 'rabbit', 'fox', 'penguin', 'canary', 'owl', 'octopus') then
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
