# Руководство по настройке Supabase Auth & RLS политик

Этот документ описывает внутреннюю архитектуру систем безопасности, развернутых в схеме `/supabase_schema.sql`, и регламентирует шаги для их окончательной активации на вашей инстанции Supabase.

---

## 1. Схема синхронизации пользователей (Auth -> Public.Users)

Для бесшовной интеграции авторизации Supabase с вашими бизнес-данными настроен специальный триггер в схеме PostgreSQL. 

При создании учетной записи через Supabase Auth (например, форму регистрации на клиенте), в системной таблице `auth.users` порождается новая запись. Система автоматически запускает функцию `public.handle_new_user()`:

```sql
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
BEGIN
    INSERT INTO public.users (id, email, full_name, role, company_id, created_at)
    VALUES (
        NEW.id,
        NEW.email,
        COALESCE(NEW.raw_user_meta_data->>'fullName', NEW.raw_user_meta_data->>'full_name', 'Сотрудник СУ'),
        COALESCE(NEW.raw_user_meta_data->>'role', 'employee'),
        COALESCE((NEW.raw_user_meta_data->>'companyId')::uuid, NULL),
        COALESCE(NEW.created_at, now())
    );
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

**Особенности работы:**
* **`SECURITY DEFINER`**: Функция выполняется с правами суперпользователя Bypass RLS, что позволяет вставлять данные в защищенную таблицу `public.users` без предварительной авторизации.
* **Metadata Parsing**: Роль, полное имя и ID компании извлекаются напрямую из объекта `user_metadata`, передаваемого при регистрации со стороны фронтенда.

---

## 2. Изоляция Данных (Multi-Tenancy) на уровне RLS

Для всех системных таблиц принудительно включен режим **Row Level Security (RLS)**. Пользователи одной строительной компании полностью изолированы от данных другой. 

Это достигается использованием двух оптимизированных функций-помощников в PostgreSQL:

### Получение текущей организации пользователя
```sql
CREATE OR REPLACE FUNCTION public.get_auth_company_id()
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER AS $$
    SELECT company_id FROM public.users WHERE id = auth.uid();
$$;
```

### Проверка административных прав
```sql
CREATE OR REPLACE FUNCTION public.is_auth_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$
    SELECT COALESCE(role IN ('admin', 'super_admin'), false) FROM public.users WHERE id = auth.uid();
$$;
```

---

## 3. Настроенные политики доступа

### Таблица `public.companies` (Тенанты)
* **Политика SELECT / INSERT**: Аутентифицированные пользователи могут находить организации.
* **Политика UPDATE**: Только администратор компании (`is_auth_admin()`) или пользователь с совпадающим `company_id` может обновлять сведения.

### Таблица `public.users` (Профили сотрудников)
* Доступ на чтение разрешен только сотрудникам **той же самой компании** или глобальным администраторам:
  ```sql
  CREATE POLICY select_users ON public.users 
  FOR SELECT TO authenticated 
  USING (is_auth_admin() OR company_id = get_auth_company_id());
  ```

### Таблицы проектов (`projects`), шифров бюджета (`budget_codes`), поставщиков (`suppliers`), юрлиц (`internal_companies`), подрядчиков (`contractors`)
* Полная изоляция по `company_id`. Данные доступны на чтение и редактирование исключительно в рамках своей компании. Внесение изменений во вспомогательные справочники разрешено только наделенным соответствующими ролями пользователям.

### Строительные заявки (`public.requests`)
* Просмотр доступен всем авторизованным пользователям в границах их компании (`company_id = get_auth_company_id()`).
* **Удаление**: Разрешено только для заявок в статусе `'draft'` (Черновик) инициаторам, либо администраторам. Согласованные и находящиеся в работе заявки удалить нельзя.

---

## 4. Инструкция по развертыванию в панели Supabase

1. Перейдите в **Supabase Dashboard** в вашем веб-браузере.
2. Откройте панель **SQL Editor** в левом боковом меню.
3. Нажмите **New Query** (Создать новый запрос).
4. Скопируйте целиком содержимое файла `supabase_schema.sql` из вашего репозитория.
5. Нажмите зеленую кнопку **Run** в правом нижнем углу консоли.
6. Убедитесь в успешном завершении операции (вы увидите сообщение `Success`). Все таблицы, индексы, триггеры, функции и RLS политики автоматически вступят в силу!
7. Настройки аутентификации готовы к приему запросов с фронтенд-приложения.
