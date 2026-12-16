create table if not exists app_user (
  id text primary key,
  sub text not null,
  stage text not null,
  email text not null default '',
  name text not null default '',
  role text not null check (role in ('owner', 'member')),
  timezone text not null default 'America/New_York',
  calorie_goal integer,
  sodium_mg_goal integer,
  fluid_oz_goal integer,
  clinic_name text not null default 'Example clinic',
  checkin_time text not null default '20:00',
  created_at timestamptz not null default now()
);

create unique index if not exists app_user_one_owner_per_stage
  on app_user (stage) where role = 'owner';

create table if not exists allowlist (
  email text primary key,
  created_at timestamptz not null default now()
);

create table if not exists daily_log (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references app_user (id) on delete cascade,
  log_date date not null,
  cough smallint check (cough is null or cough between 0 and 4),
  mucus_amount smallint check (mucus_amount is null or mucus_amount between 0 and 4),
  mucus_color text,
  sob smallint check (sob is null or sob between 0 and 4),
  energy smallint check (energy is null or energy between 0 and 4),
  sleep_hours numeric(4,1) check (sleep_hours is null or sleep_hours between 0 and 24),
  sleep_quality smallint check (sleep_quality is null or sleep_quality between 0 and 4),
  appetite smallint check (appetite is null or appetite between 0 and 4),
  gi smallint check (gi is null or gi between 0 and 4),
  weight_lb numeric(5,1) check (weight_lb is null or weight_lb between 40 and 500),
  temperature_f numeric(4,1) check (temperature_f is null or temperature_f between 90 and 110),
  notes text not null default '',
  is_sample boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (user_id, log_date)
);

create table if not exists treatment (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references app_user (id) on delete cascade,
  name text not null,
  kind text not null check (kind in ('airway', 'nebulizer', 'other')),
  times text[] not null default '{}',
  active boolean not null default true,
  sort_order integer not null default 0,
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists treatment_check (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references app_user (id) on delete cascade,
  treatment_id uuid not null references treatment (id) on delete cascade,
  log_date date not null,
  slot_time text not null,
  completed_at timestamptz,
  is_sample boolean not null default false,
  unique (treatment_id, log_date, slot_time)
);

create table if not exists medication (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references app_user (id) on delete cascade,
  name text not null,
  dose text not null default '',
  frequency text not null default '',
  times text[] not null default '{}',
  pharmacy text not null default '',
  refill_on date,
  days_supply integer,
  supply_started_on date,
  remind_days integer not null default 7,
  with_meals boolean not null default false,
  active boolean not null default true,
  notes text not null default '',
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists med_check (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references app_user (id) on delete cascade,
  medication_id uuid not null references medication (id) on delete cascade,
  log_date date not null,
  slot_time text not null,
  taken_at timestamptz,
  is_sample boolean not null default false,
  unique (medication_id, log_date, slot_time)
);

create table if not exists meal (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references app_user (id) on delete cascade,
  logged_at timestamptz not null,
  log_date date not null,
  notes text not null default '',
  photo bytea,
  photo_type text,
  enzyme_answered boolean not null default false,
  is_sample boolean not null default false
);

create table if not exists meal_item (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references app_user (id) on delete cascade,
  meal_id uuid not null references meal (id) on delete cascade,
  name text not null,
  portion text not null default '',
  calories integer not null default 0,
  sodium_mg integer not null default 0,
  fat_g numeric(6,1),
  protein_g numeric(6,1),
  sort_order integer not null default 0
);

create table if not exists food_entry (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references app_user (id) on delete cascade,
  logged_at timestamptz not null,
  log_date date not null,
  name text not null,
  calories integer not null default 0,
  sodium_mg integer not null default 0,
  fat_g numeric(6,1),
  protein_g numeric(6,1),
  fluid_oz numeric(5,1),
  is_sample boolean not null default false
);

create table if not exists enzyme_log (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references app_user (id) on delete cascade,
  meal_id uuid references meal (id) on delete set null,
  logged_at timestamptz not null,
  log_date date not null,
  meal_label text not null default '',
  capsules integer not null default 0,
  taken boolean not null default true,
  is_sample boolean not null default false
);

create table if not exists spirometry (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references app_user (id) on delete cascade,
  measured_on date not null,
  fev1_liters numeric(4,2),
  fev1_percent numeric(5,1),
  fvc_liters numeric(4,2),
  source text not null check (source in ('clinic', 'home')),
  notes text not null default '',
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists doctor_question (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references app_user (id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  resolved boolean not null default false,
  is_sample boolean not null default false
);

create table if not exists push_subscription (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references app_user (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

create table if not exists app_kv (
  name text primary key,
  value text not null
);

create table if not exists reminder_sent (
  user_id text not null references app_user (id) on delete cascade,
  kind text not null,
  slot_key text not null,
  sent_on date not null,
  primary key (user_id, kind, slot_key, sent_on)
);

create index if not exists daily_log_user_date on daily_log (user_id, log_date desc);
create index if not exists treatment_user on treatment (user_id, sort_order);
create index if not exists treatment_check_user_date on treatment_check (user_id, log_date);
create index if not exists medication_user on medication (user_id);
create index if not exists med_check_user_date on med_check (user_id, log_date);
create index if not exists meal_user_time on meal (user_id, logged_at desc);
create index if not exists meal_item_meal on meal_item (meal_id, sort_order);
create index if not exists food_user_date on food_entry (user_id, log_date);
create index if not exists enzyme_user_date on enzyme_log (user_id, log_date);
create index if not exists spiro_user_date on spirometry (user_id, measured_on);
create index if not exists question_user on doctor_question (user_id, created_at desc);
