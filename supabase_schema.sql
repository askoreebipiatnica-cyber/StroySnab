-- =====================================================================
-- SUPABASE POSTGRESQL INITIAL DATABASE SCHEMA & SECURITY POLICIES
-- Generated: 2026-05-22
-- Target System: Supabase / PostgreSQL 15+
-- =====================================================================

-- Enable UUID Extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ==========================================
-- 1. COMPANIES (Тенанты / Организации)
-- ==========================================
CREATE TABLE public.companies (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);

COMMENT ON TABLE public.companies IS 'Строительные организации (テナント/Тенанты)';
COMMENT ON COLUMN public.companies.id IS 'Уникальный идентификатор компании';
COMMENT ON COLUMN public.companies.name IS 'Название строительной компании';

-- ==========================================
-- 2. USERS (Пользователи / Профили)
-- ==========================================
CREATE TABLE public.users (
    id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email text UNIQUE NOT NULL,
    full_name text NOT NULL,
    role text NOT NULL CHECK (role IN ('admin', 'super_admin', 'foreman', 'procurement', 'manager', 'employee')),
    company_id uuid REFERENCES public.companies(id) ON DELETE SET NULL,
    assigned_project_ids uuid[] DEFAULT '{}'::uuid[] NOT NULL,
    created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);

COMMENT ON TABLE public.users IS 'Профили пользователей / сотрудников, связанных с Auth';
COMMENT ON COLUMN public.users.id IS 'Соответствует UUID в auth.users';
COMMENT ON COLUMN public.users.role IS 'Роль сотрудника в системе';
COMMENT ON COLUMN public.users.assigned_project_ids IS 'Массив ID объектов, закрепленных за сотрудником';

-- ==========================================
-- 3. PROJECTS (Строительные Объекты)
-- ==========================================
CREATE TABLE public.projects (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    address text,
    base_code text,
    project_manager_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
    company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);

COMMENT ON TABLE public.projects IS 'Строительные объекты';
COMMENT ON COLUMN public.projects.base_code IS 'Базовый код/аббревиатура объекта (например, ЖК-01)';
COMMENT ON COLUMN public.projects.project_manager_id IS 'Ответственный РП (Руководитель проекта)';

-- ==========================================
-- 4. BUDGET CODES (Шифры Бюджета)
-- ==========================================
CREATE TABLE public.budget_codes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code text NOT NULL,
    name text NOT NULL,
    project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
    CONSTRAINT unique_project_budget_code UNIQUE (project_id, code)
);

COMMENT ON TABLE public.budget_codes IS 'Разделы бюджета проекта (АР, КЖ, ОВ и др.)';

-- ==========================================
-- 5. SUPPLIERS (Поставщики материалов)
-- ==========================================
CREATE TABLE public.suppliers (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    contacts text,
    inn text,
    company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);

COMMENT ON TABLE public.suppliers IS 'Единый справочник поставщиков компании';

-- ==========================================
-- 6. INTERNAL COMPANIES (Внутренние / Дочерние организации)
-- ==========================================
CREATE TABLE public.internal_companies (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    activity_type text,
    project_roles text[] DEFAULT '{}'::text[] NOT NULL,
    requisites jsonb DEFAULT '{}'::jsonb NOT NULL,
    company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);

COMMENT ON TABLE public.internal_companies IS 'Собственные юридические лица организации';

-- ==========================================
-- 7. CONTRACTORS (Подрядчики)
-- ==========================================
CREATE TABLE public.contractors (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    assigned_project_ids uuid[] DEFAULT '{}'::uuid[] NOT NULL,
    contacts text,
    employees jsonb DEFAULT '[]'::jsonb NOT NULL,
    company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);

COMMENT ON TABLE public.contractors IS 'Реестр субподрядных организаций';

-- ==========================================
-- 8. REQUESTS (Заявки на материалы)
-- ==========================================
CREATE TABLE public.requests (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    number text NOT NULL,
    date timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
    author_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    author_name text,
    project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    project_name text,
    budget_code_id uuid NOT NULL REFERENCES public.budget_codes(id) ON DELETE CASCADE,
    budget_code text,
    status text NOT NULL CHECK (status IN ('draft', 'pending', 'approved', 'working', 'ordered', 'delivered', 'rejected')),
    delivery_date date,
    comment text,
    total_sum numeric(15,2) DEFAULT 0.00 NOT NULL,
    pm_approved boolean DEFAULT false NOT NULL,
    pm_approver_name text,
    admin_approved boolean DEFAULT false NOT NULL,
    admin_approver_name text,
    company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);

COMMENT ON TABLE public.requests IS 'Реестр заявок на снабжение строительных объектов';

-- ==========================================
-- 9. REQUEST ITEMS (Позиции в заявках)
-- ==========================================
CREATE TABLE public.request_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    request_id uuid NOT NULL REFERENCES public.requests(id) ON DELETE CASCADE,
    index integer NOT NULL,
    material_name text NOT NULL,
    unit text NOT NULL,
    quantity numeric(12,4) DEFAULT 0.0000 NOT NULL CHECK (quantity >= 0),
    price numeric(15,2) DEFAULT 0.00 NOT NULL,
    sum numeric(15,2) DEFAULT 0.00 NOT NULL,
    supplier_name text,
    article text,
    note text,
    company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);

COMMENT ON TABLE public.request_items IS 'Спецификация (позиции материалов) конкретной заявки';

-- ==========================================
-- 10. REQUEST ATTACHMENTS (Вложения / Документы)
-- ==========================================
CREATE TABLE public.request_attachments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    request_id uuid NOT NULL REFERENCES public.requests(id) ON DELETE CASCADE,
    name text NOT NULL,
    url text NOT NULL,
    size bigint,
    type text,
    uploaded_by text,
    created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);

COMMENT ON TABLE public.request_attachments IS 'Файлы документов, чертежей и счетов, прикрепленные к заявкам';

-- ==========================================
-- 11. AUDIT LOGS (История изменений заявок)
-- ==========================================
CREATE TABLE public.request_audit_logs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    request_id uuid NOT NULL REFERENCES public.requests(id) ON DELETE CASCADE,
    user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
    user_name text,
    action text NOT NULL,
    details text,
    created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);

COMMENT ON TABLE public.request_audit_logs IS 'Исторический лог изменений статусов и параметров заявок';

-- ==========================================
-- 12. NOTIFICATIONS (Системные оповещения)
-- ==========================================
CREATE TABLE public.notifications (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    title text NOT NULL,
    message text NOT NULL,
    type text NOT NULL CHECK (type IN ('status_change', 'approval_required', 'info')),
    link text,
    read boolean DEFAULT false NOT NULL,
    company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);

COMMENT ON TABLE public.notifications IS 'Уведомления для информирования снабженцев, прорабов и руководителей';


-- =====================================================================
-- PERFORMANCE INDEXES (Оптимизация производительности запросов)
-- =====================================================================
CREATE INDEX idx_users_company ON public.users(company_id);
CREATE INDEX idx_projects_company ON public.projects(company_id);
CREATE INDEX idx_budget_codes_project ON public.budget_codes(project_id);
CREATE INDEX idx_requests_company ON public.requests(company_id);
CREATE INDEX idx_requests_project ON public.requests(project_id);
CREATE INDEX idx_requests_status ON public.requests(status);
CREATE INDEX idx_request_items_request ON public.request_items(request_id);
CREATE INDEX idx_request_attachments_request ON public.request_attachments(request_id);
CREATE INDEX idx_request_audit_logs_request ON public.request_audit_logs(request_id);
CREATE INDEX idx_notifications_user ON public.notifications(user_id, read);


-- =====================================================================
-- TRIGGERS & FUNCTIONS (Триггеры авторегулировки)
-- =====================================================================

-- 1. Функция автообновления timestamps
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS trigger AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_requests_updated_at
    BEFORE UPDATE ON public.requests
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 2. Триггер для автоматической регистрации пользователя в public.users при регистрации в Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
BEGIN
    -- Никогда не доверяем клиентским метаданным (raw_user_meta_data->>'role') при регистрации.
    -- Новым пользователям по умолчанию назначается роль с минимальными привилегиями ('employee').
    INSERT INTO public.users (id, email, full_name, role, company_id, created_at)
    VALUES (
        NEW.id,
        NEW.email,
        COALESCE(NEW.raw_user_meta_data->>'fullName', NEW.raw_user_meta_data->>'full_name', 'Сотрудник СУ'),
        'employee',
        NULL,
        COALESCE(NEW.created_at, now())
    );
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();


-- =====================================================================
-- ROW LEVEL SECURITY (Политики безопасности RLS)
-- =====================================================================

-- Helper 1: Получение ID компании текущего пользователя
CREATE OR REPLACE FUNCTION public.get_auth_company_id()
RETURNS uuid
LANGUAGE sql
STABLE SECURITY DEFINER
PARALLEL SAFE
AS $$
    SELECT company_id FROM public.users WHERE id = auth.uid();
$$;

-- Helper 2: Получение роли текущего пользователя
CREATE OR REPLACE FUNCTION public.get_auth_role()
RETURNS text
LANGUAGE sql
STABLE SECURITY DEFINER
PARALLEL SAFE
AS $$
    SELECT role FROM public.users WHERE id = auth.uid();
$$;

-- Helper 3: Глобальный супер-администратор
CREATE OR REPLACE FUNCTION public.is_auth_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
PARALLEL SAFE
AS $$
    SELECT COALESCE(role = 'super_admin', false) FROM public.users WHERE id = auth.uid();
$$;

-- Helper 4: Администратор в рамках своей компании
CREATE OR REPLACE FUNCTION public.is_auth_company_admin()
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
PARALLEL SAFE
AS $$
    SELECT COALESCE(role = 'admin', false) FROM public.users WHERE id = auth.uid();
$$;

-- Helper 5: Проверка принадлежности заявки к компании пользователя
CREATE OR REPLACE FUNCTION public.can_access_request(target_request_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
PARALLEL SAFE
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.requests r
        WHERE r.id = target_request_id
          AND (public.is_auth_super_admin() OR r.company_id = public.get_auth_company_id())
    );
$$;


-- Включение RLS для всех таблиц
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.budget_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.internal_companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contractors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;


-- POLICIES: companies
CREATE POLICY select_companies ON public.companies FOR SELECT TO authenticated
    USING (is_auth_super_admin() OR id = get_auth_company_id());
CREATE POLICY insert_companies ON public.companies FOR INSERT TO authenticated
    WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY update_companies ON public.companies FOR UPDATE TO authenticated
    USING (is_auth_super_admin() OR (is_auth_company_admin() AND id = get_auth_company_id()))
    WITH CHECK (is_auth_super_admin() OR (is_auth_company_admin() AND id = get_auth_company_id()));
CREATE POLICY delete_companies ON public.companies FOR DELETE TO authenticated
    USING (is_auth_super_admin());

-- POLICIES: users (строгая защита от самоповышения роли и смены компании)
CREATE POLICY select_users ON public.users FOR SELECT TO authenticated
    USING (is_auth_super_admin() OR id = auth.uid() OR company_id = get_auth_company_id());
CREATE POLICY insert_users ON public.users FOR INSERT TO authenticated
    WITH CHECK (
        is_auth_super_admin()
        OR (is_auth_company_admin() AND company_id = get_auth_company_id() AND role <> 'super_admin')
        OR (id = auth.uid() AND role = 'employee')
    );
CREATE POLICY update_users ON public.users FOR UPDATE TO authenticated
    USING (
        is_auth_super_admin()
        OR (is_auth_company_admin() AND company_id = get_auth_company_id() AND role <> 'super_admin')
        OR id = auth.uid()
    )
    WITH CHECK (
        is_auth_super_admin()
        OR (is_auth_company_admin() AND company_id = get_auth_company_id() AND role <> 'super_admin')
        OR (id = auth.uid() AND role = get_auth_role() AND company_id IS NOT DISTINCT FROM get_auth_company_id())
    );
CREATE POLICY delete_users ON public.users FOR DELETE TO authenticated
    USING (
        is_auth_super_admin()
        OR (is_auth_company_admin() AND company_id = get_auth_company_id() AND role <> 'super_admin' AND id <> auth.uid())
    );

-- POLICIES: projects
CREATE POLICY select_projects ON public.projects FOR SELECT TO authenticated
    USING (is_auth_super_admin() OR company_id = get_auth_company_id());
CREATE POLICY insert_projects ON public.projects FOR INSERT TO authenticated
    WITH CHECK (is_auth_super_admin() OR (is_auth_company_admin() AND company_id = get_auth_company_id()));
CREATE POLICY update_projects ON public.projects FOR UPDATE TO authenticated
    USING (is_auth_super_admin() OR (is_auth_company_admin() AND company_id = get_auth_company_id()))
    WITH CHECK (is_auth_super_admin() OR (is_auth_company_admin() AND company_id = get_auth_company_id()));
CREATE POLICY delete_projects ON public.projects FOR DELETE TO authenticated
    USING (is_auth_super_admin() OR (is_auth_company_admin() AND company_id = get_auth_company_id()));

-- POLICIES: budget_codes
CREATE POLICY select_budget_codes ON public.budget_codes FOR SELECT TO authenticated
    USING (is_auth_super_admin() OR company_id = get_auth_company_id());
CREATE POLICY insert_budget_codes ON public.budget_codes FOR INSERT TO authenticated
    WITH CHECK (is_auth_super_admin() OR (is_auth_company_admin() AND company_id = get_auth_company_id()));
CREATE POLICY update_budget_codes ON public.budget_codes FOR UPDATE TO authenticated
    USING (is_auth_super_admin() OR (is_auth_company_admin() AND company_id = get_auth_company_id()))
    WITH CHECK (is_auth_super_admin() OR (is_auth_company_admin() AND company_id = get_auth_company_id()));
CREATE POLICY delete_budget_codes ON public.budget_codes FOR DELETE TO authenticated
    USING (is_auth_super_admin() OR (is_auth_company_admin() AND company_id = get_auth_company_id()));

-- POLICIES: suppliers
CREATE POLICY select_suppliers ON public.suppliers FOR SELECT TO authenticated
    USING (is_auth_super_admin() OR company_id = get_auth_company_id());
CREATE POLICY insert_suppliers ON public.suppliers FOR INSERT TO authenticated
    WITH CHECK (is_auth_super_admin() OR (is_auth_company_admin() AND company_id = get_auth_company_id()));
CREATE POLICY update_suppliers ON public.suppliers FOR UPDATE TO authenticated
    USING (is_auth_super_admin() OR (is_auth_company_admin() AND company_id = get_auth_company_id()))
    WITH CHECK (is_auth_super_admin() OR (is_auth_company_admin() AND company_id = get_auth_company_id()));
CREATE POLICY delete_suppliers ON public.suppliers FOR DELETE TO authenticated
    USING (is_auth_super_admin() OR (is_auth_company_admin() AND company_id = get_auth_company_id()));

-- POLICIES: internal_companies
CREATE POLICY select_internal_companies ON public.internal_companies FOR SELECT TO authenticated
    USING (is_auth_super_admin() OR company_id = get_auth_company_id());
CREATE POLICY insert_internal_companies ON public.internal_companies FOR INSERT TO authenticated
    WITH CHECK (is_auth_super_admin() OR (is_auth_company_admin() AND company_id = get_auth_company_id()));
CREATE POLICY update_internal_companies ON public.internal_companies FOR UPDATE TO authenticated
    USING (is_auth_super_admin() OR (is_auth_company_admin() AND company_id = get_auth_company_id()))
    WITH CHECK (is_auth_super_admin() OR (is_auth_company_admin() AND company_id = get_auth_company_id()));
CREATE POLICY delete_internal_companies ON public.internal_companies FOR DELETE TO authenticated
    USING (is_auth_super_admin() OR (is_auth_company_admin() AND company_id = get_auth_company_id()));

-- POLICIES: contractors
CREATE POLICY select_contractors ON public.contractors FOR SELECT TO authenticated
    USING (is_auth_super_admin() OR company_id = get_auth_company_id());
CREATE POLICY insert_contractors ON public.contractors FOR INSERT TO authenticated
    WITH CHECK (is_auth_super_admin() OR (is_auth_company_admin() AND company_id = get_auth_company_id()));
CREATE POLICY update_contractors ON public.contractors FOR UPDATE TO authenticated
    USING (is_auth_super_admin() OR (is_auth_company_admin() AND company_id = get_auth_company_id()))
    WITH CHECK (is_auth_super_admin() OR (is_auth_company_admin() AND company_id = get_auth_company_id()));
CREATE POLICY delete_contractors ON public.contractors FOR DELETE TO authenticated
    USING (is_auth_super_admin() OR (is_auth_company_admin() AND company_id = get_auth_company_id()));

-- POLICIES: requests (строгий ролевой цикл)
CREATE POLICY select_requests ON public.requests FOR SELECT TO authenticated
    USING (is_auth_super_admin() OR company_id = get_auth_company_id());
CREATE POLICY insert_requests ON public.requests FOR INSERT TO authenticated
    WITH CHECK (
        is_auth_super_admin()
        OR (company_id = get_auth_company_id() AND author_id = auth.uid() AND status IN ('draft', 'pending'))
    );
CREATE POLICY update_requests ON public.requests FOR UPDATE TO authenticated
    USING (
        is_auth_super_admin()
        OR (is_auth_company_admin() AND company_id = get_auth_company_id())
        OR (company_id = get_auth_company_id() AND author_id = auth.uid() AND status = 'draft')
    )
    WITH CHECK (
        is_auth_super_admin()
        OR (is_auth_company_admin() AND company_id = get_auth_company_id())
        OR (company_id = get_auth_company_id() AND author_id = auth.uid() AND status IN ('draft', 'pending'))
    );
CREATE POLICY delete_requests ON public.requests FOR DELETE TO authenticated
    USING (
        is_auth_super_admin()
        OR (is_auth_company_admin() AND company_id = get_auth_company_id())
        OR (company_id = get_auth_company_id() AND author_id = auth.uid() AND status = 'draft')
    );

-- POLICIES: request_items
CREATE POLICY select_request_items ON public.request_items FOR SELECT TO authenticated
    USING (is_auth_super_admin() OR company_id = get_auth_company_id());
CREATE POLICY insert_request_items ON public.request_items FOR INSERT TO authenticated
    WITH CHECK (is_auth_super_admin() OR (company_id = get_auth_company_id() AND can_access_request(request_id)));
CREATE POLICY update_request_items ON public.request_items FOR UPDATE TO authenticated
    USING (is_auth_super_admin() OR (is_auth_company_admin() AND company_id = get_auth_company_id()))
    WITH CHECK (is_auth_super_admin() OR (is_auth_company_admin() AND company_id = get_auth_company_id()));
CREATE POLICY delete_request_items ON public.request_items FOR DELETE TO authenticated
    USING (is_auth_super_admin() OR (is_auth_company_admin() AND company_id = get_auth_company_id()));

-- POLICIES: request_attachments (строгая изоляция через родительскую заявку)
CREATE POLICY select_request_attachments ON public.request_attachments FOR SELECT TO authenticated
    USING (can_access_request(request_id));
CREATE POLICY insert_request_attachments ON public.request_attachments FOR INSERT TO authenticated
    WITH CHECK (can_access_request(request_id));
CREATE POLICY delete_request_attachments ON public.request_attachments FOR DELETE TO authenticated
    USING ((is_auth_super_admin() OR is_auth_company_admin()) AND can_access_request(request_id));

-- POLICIES: request_audit_logs (неизменяемый журнал, только чтение и добавление в рамках компании)
CREATE POLICY select_request_audit_logs ON public.request_audit_logs FOR SELECT TO authenticated
    USING (can_access_request(request_id));
CREATE POLICY insert_request_audit_logs ON public.request_audit_logs FOR INSERT TO authenticated
    WITH CHECK (can_access_request(request_id) AND user_id = auth.uid());

-- POLICIES: notifications
CREATE POLICY select_notifications ON public.notifications FOR SELECT TO authenticated
    USING (user_id = auth.uid() OR is_auth_super_admin());
CREATE POLICY insert_notifications ON public.notifications FOR INSERT TO authenticated
    WITH CHECK (is_auth_super_admin() OR company_id = get_auth_company_id());
CREATE POLICY update_notifications ON public.notifications FOR UPDATE TO authenticated
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());
CREATE POLICY delete_notifications ON public.notifications FOR DELETE TO authenticated
    USING (user_id = auth.uid() OR is_auth_super_admin());
