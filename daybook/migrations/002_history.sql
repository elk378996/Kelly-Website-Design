alter table medication add column if not exists import_key text;
alter table medication add column if not exists imported_at timestamptz;
create unique index if not exists medication_import_key
  on medication (user_id, import_key) where import_key is not null;

alter table spirometry add column if not exists import_key text;
alter table spirometry add column if not exists imported_at timestamptz;
create unique index if not exists spirometry_import_key
  on spirometry (user_id, import_key) where import_key is not null;

alter table daily_log add column if not exists weight_imported boolean not null default false;

create table if not exists condition (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references app_user (id) on delete cascade,
  name text not null,
  noted_on date,
  notes text not null default '',
  import_key text,
  imported_at timestamptz,
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);

create unique index if not exists condition_import_key
  on condition (user_id, import_key) where import_key is not null;
create index if not exists condition_user on condition (user_id, name);

create table if not exists care_contact (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references app_user (id) on delete cascade,
  name text not null,
  role text not null default '',
  organization text not null default '',
  phone text not null default '',
  notes text not null default '',
  import_key text,
  imported_at timestamptz,
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);

create unique index if not exists care_contact_import_key
  on care_contact (user_id, import_key) where import_key is not null;
create index if not exists care_contact_user on care_contact (user_id, name);

create table if not exists appointment (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references app_user (id) on delete cascade,
  appt_date date not null,
  appt_time text,
  place text not null default '',
  with_whom text not null default '',
  reason text not null default '',
  notes text not null default '',
  import_key text,
  imported_at timestamptz,
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);

create unique index if not exists appointment_import_key
  on appointment (user_id, import_key) where import_key is not null;
create index if not exists appointment_user_date on appointment (user_id, appt_date);

create table if not exists lab_note (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references app_user (id) on delete cascade,
  noted_on date not null,
  title text not null,
  notes text not null default '',
  import_key text,
  imported_at timestamptz,
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);

create unique index if not exists lab_note_import_key
  on lab_note (user_id, import_key) where import_key is not null;
create index if not exists lab_note_user_date on lab_note (user_id, noted_on desc);
