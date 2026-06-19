-- Must be the very first thing you run
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";  -- For fast text search later

-- --------------------------------------------------------

CREATE TABLE public.orgs (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name              TEXT NOT NULL,
  country           TEXT NOT NULL DEFAULT 'Nigeria',
  sector            TEXT NOT NULL DEFAULT 'Banking',
  tier              TEXT NOT NULL DEFAULT 'STARTER'
                    CHECK (tier IN ('STARTER','GROWTH','SCALE','ENTERPRISE')),
  status            TEXT NOT NULL DEFAULT 'ACTIVE'
                    CHECK (status IN ('ACTIVE','SUSPENDED','TRIAL','CANCELLED')),
  licence_expiry    DATE,
  assessment_count  INTEGER NOT NULL DEFAULT 0,
  monthly_limit     INTEGER NOT NULL DEFAULT 100,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT orgs_name_unique UNIQUE (name)
);

CREATE INDEX idx_orgs_status ON public.orgs (status);
CREATE INDEX idx_orgs_tier   ON public.orgs (tier);

-- Auto-update updated_at on every change
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_orgs_updated_at ON public.orgs;
CREATE TRIGGER trg_orgs_updated_at
BEFORE UPDATE ON public.orgs
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- --------------------------------------------------------

-- This table stores application-level user profiles.
-- It is linked to Supabase Auth via auth_user_id.
CREATE TABLE public.users (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  auth_user_id      UUID UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  org_id            UUID NOT NULL REFERENCES public.orgs(id) ON DELETE CASCADE,
  name              TEXT NOT NULL,
  email             TEXT NOT NULL,
  role              TEXT NOT NULL DEFAULT 'LOAN_OFFICER'
                    CHECK (role IN (
                      'SUPER_ADMIN','ADMIN','CREDIT_MGR',
                      'LOAN_OFFICER','ANALYST','AUDITOR','VIEWER'
                    )),
  status            TEXT NOT NULL DEFAULT 'ACTIVE'
                    CHECK (status IN ('ACTIVE','SUSPENDED','PENDING')),
  department        TEXT,
  is_platform_admin BOOLEAN NOT NULL DEFAULT FALSE,
  last_login        TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT users_email_unique UNIQUE (email)   -- platform-wide email uniqueness
);

CREATE INDEX idx_users_org_id       ON public.users (org_id);
CREATE INDEX idx_users_auth_user_id ON public.users (auth_user_id);
CREATE INDEX idx_users_email        ON public.users (email);

-- --------------------------------------------------------

CREATE TABLE public.assessments (
  id                   UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  org_id               UUID NOT NULL REFERENCES public.orgs(id) ON DELETE CASCADE,
  asmt_id              TEXT NOT NULL UNIQUE,   -- Human-readable: ASMT-2026-06-3291
  created_by_id        UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_by_name      TEXT NOT NULL,

  -- Applicant metadata (from the wizard form)
  applicant_name       TEXT NOT NULL,
  currency             TEXT NOT NULL DEFAULT 'NGN',
  loan_amount          NUMERIC(18,2) NOT NULL,
  tenor_months         INTEGER NOT NULL,
  loan_type            TEXT NOT NULL DEFAULT 'Term Loan',
  applicant_address    TEXT,
  employer_name        TEXT,
  employer_address     TEXT,
  national_id_masked   TEXT,          -- stored masked e.g. "BVN: 221***4521"
  monthly_income       NUMERIC(18,2),
  collateral_desc      TEXT,
  analyst_notes        TEXT,

  -- Uploaded document metadata
  file_name            TEXT,
  file_storage_path    TEXT,          -- path in Supabase Storage bucket
  file_size_bytes      BIGINT,
  extracted_text       TEXT,          -- raw text extracted from the PDF/DOCX
  extraction_method    TEXT,          -- 'pdf-parse', 'mammoth', 'manual', etc.

  -- Assessment configuration
  domains_selected     TEXT[] NOT NULL DEFAULT ARRAY['ALL'],
  ai_status            TEXT NOT NULL DEFAULT 'PENDING'
                       CHECK (ai_status IN ('PENDING','PROCESSING','COMPLETE','FAILED')),

  -- AI output (stored as JSONB for flexible querying)
  score                INTEGER CHECK (score BETWEEN 0 AND 100),
  risk_level           TEXT CHECK (risk_level IN ('LOW','MEDIUM','HIGH')),
  summary              TEXT,
  domains_run          TEXT[],
  red_flags            JSONB NOT NULL DEFAULT '[]'::JSONB,
  collateral_issues    JSONB NOT NULL DEFAULT '[]'::JSONB,
  follow_up_questions  TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  next_steps           JSONB NOT NULL DEFAULT '[]'::JSONB,
  recommendations      JSONB NOT NULL DEFAULT '[]'::JSONB,

  -- Model provenance
  prompt_version       TEXT DEFAULT 'ForensicPrompt_V2_2026',
  model_used           TEXT DEFAULT 'gpt-4o',
  methodology          TEXT DEFAULT 'ACFE Fraud Examiners · CBN AML/CFT 2022 · FATF Red Flags',
  input_tokens_used    INTEGER,
  output_tokens_used   INTEGER,
  pages_analyzed       INTEGER,
  words_extracted      INTEGER,
  processing_time_ms   INTEGER,

  -- Override tracking (when a loan officer manually changes the AI score)
  override_score       INTEGER,
  override_reason      TEXT,
  override_by          TEXT,
  override_at          TIMESTAMPTZ,

  processed_at         TIMESTAMPTZ,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_assessments_org_id      ON public.assessments (org_id);
CREATE INDEX idx_assessments_created_by  ON public.assessments (created_by_id);
CREATE INDEX idx_assessments_risk_level  ON public.assessments (risk_level);
CREATE INDEX idx_assessments_ai_status   ON public.assessments (ai_status);
CREATE INDEX idx_assessments_processed   ON public.assessments (processed_at DESC);
-- Full-text search on applicant name and summary
CREATE INDEX idx_assessments_fts ON public.assessments
  USING GIN (to_tsvector('english', coalesce(applicant_name,'') || ' ' || coalesce(summary,'')));

DROP TRIGGER IF EXISTS trg_assessments_updated_at ON public.assessments;
CREATE TRIGGER trg_assessments_updated_at
BEFORE UPDATE ON public.assessments
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- --------------------------------------------------------

CREATE TABLE public.audit_log (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  org_id      UUID REFERENCES public.orgs(id) ON DELETE SET NULL,
  user_id     UUID REFERENCES public.users(id) ON DELETE SET NULL,
  actor_name  TEXT NOT NULL,
  actor_email TEXT,
  action      TEXT NOT NULL,
  detail      TEXT,
  ip_address  INET,
  user_agent  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_org_id     ON public.audit_log (org_id);
CREATE INDEX idx_audit_created_at ON public.audit_log (created_at DESC);

-- --------------------------------------------------------

CREATE TABLE public.payments (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  org_id         UUID NOT NULL REFERENCES public.orgs(id) ON DELETE CASCADE,
  amount         NUMERIC(18,2) NOT NULL DEFAULT 0,
  payment_type   TEXT NOT NULL DEFAULT 'Annual Licence',
  status         TEXT NOT NULL DEFAULT 'PAID'
                 CHECK (status IN ('PAID','PENDING','OVERDUE','TRIAL')),
  payment_date   DATE NOT NULL DEFAULT CURRENT_DATE,
  reference      TEXT,
  method         TEXT NOT NULL DEFAULT 'Bank Transfer',
  note           TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.contacts (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  org_id       UUID NOT NULL REFERENCES public.orgs(id) ON DELETE CASCADE,
  contact_type TEXT NOT NULL DEFAULT 'Support'
               CHECK (contact_type IN ('Support','Sales','Onboarding','Billing','Technical','Executive')),
  subject      TEXT NOT NULL,
  note         TEXT,
  logged_by    TEXT NOT NULL DEFAULT 'Platform Admin',
  contact_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- --------------------------------------------------------

-- Increment when an assessment is completed (not just created)
CREATE OR REPLACE FUNCTION on_assessment_complete()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.ai_status = 'COMPLETE' AND OLD.ai_status != 'COMPLETE' THEN
    UPDATE public.orgs
    SET assessment_count = assessment_count + 1
    WHERE id = NEW.org_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_assessment_complete ON public.assessments;
CREATE TRIGGER trg_assessment_complete
AFTER UPDATE ON public.assessments
FOR EACH ROW EXECUTE FUNCTION on_assessment_complete();

-- Decrement when deleted
CREATE OR REPLACE FUNCTION on_assessment_delete()
RETURNS TRIGGER AS $$
BEGIN
  IF OLD.ai_status = 'COMPLETE' THEN
    UPDATE public.orgs
    SET assessment_count = GREATEST(0, assessment_count - 1)
    WHERE id = OLD.org_id;
  END IF;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_assessment_delete ON public.assessments;
CREATE TRIGGER trg_assessment_delete
AFTER DELETE ON public.assessments
FOR EACH ROW EXECUTE FUNCTION on_assessment_delete();

-- --------------------------------------------------------

-- Enable RLS on all tables
ALTER TABLE public.orgs        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_log   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contacts    ENABLE ROW LEVEL SECURITY;

-- --------------------------------------------------------

-- Get the org_id of the currently signed-in user
CREATE OR REPLACE FUNCTION get_my_org_id()
RETURNS UUID AS $$
  SELECT org_id FROM public.users
  WHERE auth_user_id = auth.uid()
  LIMIT 1;
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Check if the current user is a platform admin
CREATE OR REPLACE FUNCTION is_platform_admin()
RETURNS BOOLEAN AS $$
  SELECT COALESCE(
    (SELECT is_platform_admin FROM public.users
     WHERE auth_user_id = auth.uid() LIMIT 1),
    FALSE
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Check if the current user has one of the given roles
CREATE OR REPLACE FUNCTION has_role(allowed_roles TEXT[])
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users
    WHERE auth_user_id = auth.uid()
    AND role = ANY(allowed_roles)
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- --------------------------------------------------------

-- ORGS: users see only their own org; platform admins see all
DROP POLICY IF EXISTS "org_users_read_own_org" ON public.orgs;
CREATE POLICY "org_users_read_own_org" ON public.orgs
  FOR SELECT USING (id = get_my_org_id() OR is_platform_admin());

DROP POLICY IF EXISTS "platform_admins_write_orgs" ON public.orgs;
CREATE POLICY "platform_admins_write_orgs" ON public.orgs
  FOR ALL USING (is_platform_admin());

-- USERS: members of the same org can read each other; admins can write
DROP POLICY IF EXISTS "read_same_org_users" ON public.users;
CREATE POLICY "read_same_org_users" ON public.users
  FOR SELECT USING (org_id = get_my_org_id() OR is_platform_admin());

DROP POLICY IF EXISTS "org_admins_write_users" ON public.users;
CREATE POLICY "org_admins_write_users" ON public.users
  FOR ALL USING (
    (org_id = get_my_org_id() AND has_role(ARRAY['SUPER_ADMIN','ADMIN']))
    OR is_platform_admin()
  );

-- ASSESSMENTS: all org members can read; only authorised roles can write
DROP POLICY IF EXISTS "read_org_assessments" ON public.assessments;
CREATE POLICY "read_org_assessments" ON public.assessments
  FOR SELECT USING (org_id = get_my_org_id() OR is_platform_admin());

DROP POLICY IF EXISTS "create_assessments" ON public.assessments;
CREATE POLICY "create_assessments" ON public.assessments
  FOR INSERT WITH CHECK (
    org_id = get_my_org_id()
    AND has_role(ARRAY['SUPER_ADMIN','ADMIN','CREDIT_MGR','LOAN_OFFICER'])
  );

DROP POLICY IF EXISTS "update_assessments" ON public.assessments;
CREATE POLICY "update_assessments" ON public.assessments
  FOR UPDATE USING (
    org_id = get_my_org_id()
    AND has_role(ARRAY['SUPER_ADMIN','ADMIN','CREDIT_MGR'])
  );

DROP POLICY IF EXISTS "delete_assessments" ON public.assessments;
CREATE POLICY "delete_assessments" ON public.assessments
  FOR DELETE USING (
    org_id = get_my_org_id()
    AND has_role(ARRAY['SUPER_ADMIN','ADMIN','CREDIT_MGR'])
  );

-- AUDIT LOG: all org members can read their own log; anyone can insert (auditing)
DROP POLICY IF EXISTS "read_org_audit" ON public.audit_log;
CREATE POLICY "read_org_audit" ON public.audit_log
  FOR SELECT USING (org_id = get_my_org_id() OR is_platform_admin());

DROP POLICY IF EXISTS "insert_audit" ON public.audit_log;
CREATE POLICY "insert_audit" ON public.audit_log
  FOR INSERT WITH CHECK (org_id = get_my_org_id() OR is_platform_admin());

-- PAYMENTS & CONTACTS: platform admins only
DROP POLICY IF EXISTS "admin_payments" ON public.payments;
CREATE POLICY "admin_payments" ON public.payments FOR ALL USING (is_platform_admin());
DROP POLICY IF EXISTS "admin_contacts" ON public.contacts;
CREATE POLICY "admin_contacts" ON public.contacts FOR ALL USING (is_platform_admin());

-- --------------------------------------------------------

-- When a new Supabase Auth user is created, link them to the public.users row
-- that was pre-created by the Admin Console (matched by email)
CREATE OR REPLACE FUNCTION sync_auth_user_to_profile()
RETURNS TRIGGER AS $$
BEGIN
  -- If a public.users row with this email already exists (created by admin),
  -- link it to the new auth user
  UPDATE public.users
  SET auth_user_id = NEW.id
  WHERE email = LOWER(NEW.email)
    AND auth_user_id IS NULL;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION sync_auth_user_to_profile();

-- --------------------------------------------------------

CREATE OR REPLACE FUNCTION on_auth_sign_in()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE public.users
  SET last_login = NOW()
  WHERE auth_user_id = NEW.id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- This attaches to auth.sessions, which fires on every sign-in
DROP TRIGGER IF EXISTS on_user_sign_in ON auth.sessions;
CREATE TRIGGER on_user_sign_in
AFTER INSERT ON auth.sessions
FOR EACH ROW EXECUTE FUNCTION on_auth_sign_in();

-- --------------------------------------------------------

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('loan-documents',     'loan-documents',     false, 26214400,   -- 25 MB limit
   ARRAY['application/pdf',
          'application/msword',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document']),
  ('assessment-reports', 'assessment-reports', false, 10485760, null)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- --------------------------------------------------------

-- Users can upload to their own org's folder (path starts with org_id/)
DROP POLICY IF EXISTS "upload_own_org_docs" ON storage.objects;
CREATE POLICY "upload_own_org_docs" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'loan-documents'
    AND (storage.foldername(name))[1] = get_my_org_id()::TEXT
  );

-- Users can read their own org's documents
DROP POLICY IF EXISTS "read_own_org_docs" ON storage.objects;
CREATE POLICY "read_own_org_docs" ON storage.objects
  FOR SELECT USING (
    bucket_id = 'loan-documents'
    AND (storage.foldername(name))[1] = get_my_org_id()::TEXT
  );

-- Users can delete their own org's documents (SUPER_ADMIN / ADMIN only via app RBAC)
DROP POLICY IF EXISTS "delete_own_org_docs" ON storage.objects;
CREATE POLICY "delete_own_org_docs" ON storage.objects
  FOR DELETE USING (
    bucket_id = 'loan-documents'
    AND (storage.foldername(name))[1] = get_my_org_id()::TEXT
  );

-- --------------------------------------------------------

-- Enable Realtime on the tables that need live sync
ALTER PUBLICATION supabase_realtime ADD TABLE public.assessments;
ALTER PUBLICATION supabase_realtime ADD TABLE public.users;
ALTER PUBLICATION supabase_realtime ADD TABLE public.audit_log;
ALTER PUBLICATION supabase_realtime ADD TABLE public.orgs;