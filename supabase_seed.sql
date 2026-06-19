-- 1. Insert seed organizations
INSERT INTO public.orgs (id, name, country, sector, tier, status)
VALUES
  ('11111111-1111-1111-1111-111111111111', 'FirstBank Nigeria Ltd', 'Nigeria', 'Banking', 'ENTERPRISE', 'ACTIVE'),
  ('22222222-2222-2222-2222-222222222222', 'Sterling Micro Finance', 'Nigeria', 'Microfinance', 'GROWTH', 'ACTIVE'),
  ('33333333-3333-3333-3333-333333333333', 'Polaris Leasing Ltd', 'Nigeria', 'Leasing', 'STARTER', 'SUSPENDED')
ON CONFLICT (name) DO NOTHING;

-- 2. Insert seed users (auth_user_id initially NULL)
INSERT INTO public.users (org_id, name, email, role, status, department)
VALUES
  ('11111111-1111-1111-1111-111111111111', 'Adaeze Okafor', 'adaeze@firstbank.ng', 'SUPER_ADMIN', 'ACTIVE', 'Administration'),
  ('11111111-1111-1111-1111-111111111111', 'Chukwuemeka Eze', 'emeka@firstbank.ng', 'ADMIN', 'ACTIVE', 'Operations'),
  ('11111111-1111-1111-1111-111111111111', 'Ngozi Adeyemi', 'ngozi@firstbank.ng', 'CREDIT_MGR', 'ACTIVE', 'Credit Risk'),
  ('11111111-1111-1111-1111-111111111111', 'Babatunde Lawal', 'babs@firstbank.ng', 'LOAN_OFFICER', 'ACTIVE', 'Retail Banking'),
  ('11111111-1111-1111-1111-111111111111', 'Funmi Adeleke', 'funmi@firstbank.ng', 'ANALYST', 'ACTIVE', 'Analytics'),
  ('11111111-1111-1111-1111-111111111111', 'Kelechi Nwosu', 'kelechi@firstbank.ng', 'AUDITOR', 'ACTIVE', 'Internal Audit'),
  ('11111111-1111-1111-1111-111111111111', 'Amara Obi', 'amara@firstbank.ng', 'VIEWER', 'SUSPENDED', 'Compliance'),
  ('22222222-2222-2222-2222-222222222222', 'Ngozi Bello', 'ngozi@sterling-mf.ng', 'SUPER_ADMIN', 'ACTIVE', 'Administration'),
  ('22222222-2222-2222-2222-222222222222', 'Bayo Adeleke', 'bayo@sterling-mf.ng', 'CREDIT_MGR', 'ACTIVE', 'Credit'),
  ('22222222-2222-2222-2222-222222222222', 'Sade Okuwa', 'sade@sterling-mf.ng', 'LOAN_OFFICER', 'ACTIVE', 'Loans'),
  ('33333333-3333-3333-3333-333333333333', 'Sola Adeyemi', 'sola@polaris-lease.ng', 'SUPER_ADMIN', 'ACTIVE', 'Administration')
ON CONFLICT (email) DO NOTHING;

-- 3. Force-link any auth users that already signed up before their profile existed
UPDATE public.users u
SET auth_user_id = au.id
FROM auth.users au
WHERE lower(u.email) = lower(au.email)
  AND u.auth_user_id IS NULL;
