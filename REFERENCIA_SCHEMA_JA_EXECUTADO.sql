-- OL GESTOR | V2.1 - FUNDAÇÃO MULTIEMPRESA | 25-11-2026
-- Execute em um projeto Supabase NOVO, em SQL Editor.
-- IMPORTANTE: este script cria a estrutura e políticas iniciais, mas NÃO conecta o app.js V2.
-- Não rode repetidamente em um projeto que já contenha tabelas com estes nomes sem revisar migrações.
-- Não insira dados de clientes reais antes de concluir e testar a migração de autenticação e segurança.

create extension if not exists pgcrypto;
create schema if not exists app_private;
revoke all on schema app_private from public;
grant usage on schema app_private to authenticated;

-- 1. Plataforma, empresas e vínculo de contas do Supabase Auth.
create table public.ol_companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 160),
  business_size text not null check (business_size in ('MEI','ME','EPP')),
  segment text not null default 'outros',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.ol_platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.ol_memberships (
  company_id uuid not null references public.ol_companies(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','finance','staff')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (company_id, user_id)
);
create index idx_ol_memberships_user on public.ol_memberships(user_id);

-- 2. Operação: todos os registros pertencem explicitamente a uma empresa.
create table public.ol_clients (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.ol_companies(id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  phone text,
  notes text,
  created_at timestamptz not null default now(),
  unique (company_id, id)
);

create table public.ol_services (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.ol_companies(id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  price numeric(14,2) not null default 0 check (price >= 0),
  estimated_cost numeric(14,2) not null default 0 check (estimated_cost >= 0),
  duration_minutes int not null default 30 check (duration_minutes > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (company_id, id)
);

create table public.ol_appointments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.ol_companies(id) on delete cascade,
  client_id uuid not null,
  service_id uuid not null,
  scheduled_at timestamptz not null,
  staff_name text,
  status text not null default 'Agendado'
    check (status in ('Agendado','Confirmado','Concluído','Cancelado')),
  notes text,
  created_at timestamptz not null default now(),
  foreign key (company_id,client_id) references public.ol_clients(company_id,id),
  foreign key (company_id,service_id) references public.ol_services(company_id,id),
  unique (company_id, id)
);

create table public.ol_service_orders (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.ol_companies(id) on delete cascade,
  client_id uuid not null,
  service_id uuid not null,
  appointment_id uuid,
  description text,
  equipment text,
  address_note text,
  status text not null default 'Aberta'
    check (status in ('Aberta','Em execução','Aguardando peça','Concluída','Cancelada')),
  agreed_price numeric(14,2) not null default 0 check (agreed_price >= 0),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  foreign key (company_id,client_id) references public.ol_clients(company_id,id),
  foreign key (company_id,service_id) references public.ol_services(company_id,id),
  foreign key (company_id,appointment_id) references public.ol_appointments(company_id,id),
  unique (company_id, id)
);

create table public.ol_products (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.ol_companies(id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  price numeric(14,2) not null default 0 check (price >= 0),
  unit_cost numeric(14,2) not null default 0 check (unit_cost >= 0),
  quantity numeric(14,3) not null default 0 check (quantity >= 0),
  minimum_quantity numeric(14,3) not null default 0 check (minimum_quantity >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (company_id, id)
);

create table public.ol_sales (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.ol_companies(id) on delete cascade,
  product_id uuid not null,
  quantity numeric(14,3) not null check (quantity > 0),
  unit_price numeric(14,2) not null check (unit_price >= 0),
  total numeric(14,2) not null check (total >= 0),
  sold_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  foreign key (company_id,product_id) references public.ol_products(company_id,id),
  unique (company_id, id)
);

create table public.ol_stock_movements (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.ol_companies(id) on delete cascade,
  product_id uuid not null,
  quantity_delta numeric(14,3) not null check (quantity_delta <> 0),
  reason text not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (company_id,product_id) references public.ol_products(company_id,id)
);

create table public.ol_financial_entries (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.ol_companies(id) on delete cascade,
  entry_type text not null check (entry_type in ('income','expense')),
  description text not null,
  category text not null default 'Outros',
  amount numeric(14,2) not null check (amount >= 0),
  status text not null default 'pending' check (status in ('pending','paid','cancelled')),
  competence_date date not null,
  due_date date,
  settled_at timestamptz,
  source_type text,  -- ex.: service_order, sale, manual; vinculação transacional virá depois
  source_id uuid,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.ol_audit_events (
  id bigint generated always as identity primary key,
  company_id uuid not null references public.ol_companies(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null,
  created_at timestamptz not null default now()
);

-- 3. Funções de autorização. SECURITY DEFINER impede recursão nas políticas de vínculo.
-- Atribuições de plataforma / papéis serão feitas apenas pelo Dashboard ou backend confiável.
create or replace function app_private.is_platform_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.ol_platform_admins p
    where p.user_id = (select auth.uid())
  );
$$;

create or replace function app_private.has_company_role(
  p_company_id uuid, p_roles text[]
)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.ol_memberships m
    join public.ol_companies c on c.id = m.company_id
    where m.company_id = p_company_id
      and m.user_id = (select auth.uid())
      and m.role = any(p_roles)
      and m.is_active and c.is_active
  );
$$;

revoke all on function app_private.is_platform_admin() from public;
revoke all on function app_private.has_company_role(uuid,text[]) from public;
grant execute on function app_private.is_platform_admin() to authenticated;
grant execute on function app_private.has_company_role(uuid,text[]) to authenticated;

-- 4. RLS ligada EM TODAS as tabelas. Por padrão, quem não receber política não acessa.
alter table public.ol_companies enable row level security;
alter table public.ol_platform_admins enable row level security;
alter table public.ol_memberships enable row level security;
alter table public.ol_clients enable row level security;
alter table public.ol_services enable row level security;
alter table public.ol_appointments enable row level security;
alter table public.ol_service_orders enable row level security;
alter table public.ol_products enable row level security;
alter table public.ol_sales enable row level security;
alter table public.ol_stock_movements enable row level security;
alter table public.ol_financial_entries enable row level security;
alter table public.ol_audit_events enable row level security;

-- Chaves públicas não ganham privilégios de usuário anônimo nestas tabelas.
revoke all on public.ol_companies, public.ol_platform_admins, public.ol_memberships,
  public.ol_clients, public.ol_services, public.ol_appointments,
  public.ol_service_orders, public.ol_products, public.ol_sales,
  public.ol_stock_movements, public.ol_financial_entries, public.ol_audit_events
  from anon;

-- Leitura pelo usuário autenticado, filtrada por políticas.
grant select on public.ol_companies, public.ol_platform_admins, public.ol_memberships,
  public.ol_clients, public.ol_services, public.ol_appointments,
  public.ol_service_orders, public.ol_products, public.ol_sales,
  public.ol_stock_movements, public.ol_financial_entries, public.ol_audit_events
  to authenticated;

create policy companies_read on public.ol_companies for select to authenticated
using (
  app_private.is_platform_admin()
  or app_private.has_company_role(id, array['owner','finance','staff'])
);
create policy platform_self_read on public.ol_platform_admins for select to authenticated
using (user_id = (select auth.uid()));
create policy membership_read on public.ol_memberships for select to authenticated
using (
  user_id = (select auth.uid())
  or app_private.has_company_role(company_id, array['owner'])
);

create policy clients_read on public.ol_clients for select to authenticated
using (app_private.has_company_role(company_id, array['owner','finance','staff']));
create policy services_read on public.ol_services for select to authenticated
using (app_private.has_company_role(company_id, array['owner','finance','staff']));
create policy appointments_read on public.ol_appointments for select to authenticated
using (app_private.has_company_role(company_id, array['owner','finance','staff']));
create policy orders_read on public.ol_service_orders for select to authenticated
using (app_private.has_company_role(company_id, array['owner','finance','staff']));
create policy products_read on public.ol_products for select to authenticated
using (app_private.has_company_role(company_id, array['owner','finance','staff']));
create policy sales_read on public.ol_sales for select to authenticated
using (app_private.has_company_role(company_id, array['owner','finance','staff']));
create policy stock_read on public.ol_stock_movements for select to authenticated
using (app_private.has_company_role(company_id, array['owner','finance','staff']));
create policy financial_read on public.ol_financial_entries for select to authenticated
using (app_private.has_company_role(company_id, array['owner','finance']));
create policy audit_read on public.ol_audit_events for select to authenticated
using (app_private.has_company_role(company_id, array['owner']));

-- Escrita básica liberada SOMENTE para cadastros sem efeitos financeiros/estoque.
-- Conclusão de OS, venda, baixa de estoque, quitação, DRE e administração
-- devem usar transações no backend e terão políticas próprias na próxima etapa.
grant insert, update on public.ol_clients, public.ol_services, public.ol_appointments to authenticated;
create policy clients_insert on public.ol_clients for insert to authenticated
with check (app_private.has_company_role(company_id, array['owner','staff']));
create policy clients_update on public.ol_clients for update to authenticated
using (app_private.has_company_role(company_id, array['owner','staff']))
with check (app_private.has_company_role(company_id, array['owner','staff']));
create policy services_insert on public.ol_services for insert to authenticated
with check (app_private.has_company_role(company_id, array['owner']));
create policy services_update on public.ol_services for update to authenticated
using (app_private.has_company_role(company_id, array['owner']))
with check (app_private.has_company_role(company_id, array['owner']));
create policy appointments_insert on public.ol_appointments for insert to authenticated
with check (app_private.has_company_role(company_id, array['owner','staff']));
create policy appointments_update on public.ol_appointments for update to authenticated
using (app_private.has_company_role(company_id, array['owner','staff']))
with check (app_private.has_company_role(company_id, array['owner','staff']));

-- Nenhuma política ou permissão de INSERT/UPDATE/DELETE em membership/admin/empresa,
-- OS, produtos, estoque, vendas, financeiro e auditoria nesta fundação.
-- Isso é intencional, para evitar transações incompletas e aumento de privilégios.

create index idx_ol_clients_company on public.ol_clients(company_id);
create index idx_ol_services_company on public.ol_services(company_id);
create index idx_ol_appointments_company_date on public.ol_appointments(company_id, scheduled_at);
create index idx_ol_orders_company on public.ol_service_orders(company_id);
create index idx_ol_financial_company_date on public.ol_financial_entries(company_id, competence_date);
create index idx_ol_products_company on public.ol_products(company_id);
create index idx_ol_sales_company_date on public.ol_sales(company_id, sold_at);

-- FIM. Veja 02_GUIA.md para criar usuários, vincular empresas e testar.
