-- seniorplazapp: trozos inline direccionados por hash de parte.
-- Ejecutar UNA vez en Supabase SQL Editor. No contiene datos.
-- La app cae al inline en fila si esta tabla no existe o RLS falla.

create table if not exists public.snapshot_inline_chunks (
  user_id uuid not null references auth.users(id) on delete cascade,
  part_hash text not null check (part_hash ~ '^[0-9a-f]{64}$'),
  chunk_index int not null check (chunk_index >= 0),
  chunk_count int not null check (chunk_count > 0),
  gz_len int not null check (gz_len > 0),
  data_b64 text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, part_hash, chunk_index),
  check (chunk_index < chunk_count)
);

alter table public.snapshot_inline_chunks enable row level security;

drop policy if exists "snapshot_inline_chunks_propios"
  on public.snapshot_inline_chunks;
create policy "snapshot_inline_chunks_propios"
  on public.snapshot_inline_chunks
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

revoke all on public.snapshot_inline_chunks from anon;
grant select, insert, update, delete
  on public.snapshot_inline_chunks to authenticated;

-- Verificacion (debe devolver rls_activo = true y 1 politica):
select c.relrowsecurity as rls_activo,
       count(p.polname) as politicas
from pg_class c
left join pg_policy p on p.polrelid = c.oid
where c.oid = 'public.snapshot_inline_chunks'::regclass
group by c.relrowsecurity;
