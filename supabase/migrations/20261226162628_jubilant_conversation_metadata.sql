alter table public.jubilant_history add column if not exists title text check (title is null or char_length(title) between 1 and 120), add column if not exists pinned boolean not null default false;
create index if not exists jubilant_history_owner_pinned_changed on public.jubilant_history(owner,pinned desc,changed desc);
comment on column public.jubilant_history.title is 'Optional member-controlled conversation title; existing ownership policy applies.';
comment on column public.jubilant_history.pinned is 'Private member-controlled conversation pin; existing ownership policy applies.';
