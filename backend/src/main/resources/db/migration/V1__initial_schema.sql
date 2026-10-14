CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE companies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(180) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE app_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES companies(id),
    email VARCHAR(254) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(30) NOT NULL CHECK (role IN ('ADMIN', 'ANALYST', 'VIEWER')),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (company_id, email)
);

CREATE TABLE warehouses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES companies(id),
    code VARCHAR(100) NOT NULL,
    name VARCHAR(180) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (company_id, code)
);

CREATE TABLE materials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES companies(id),
    sku VARCHAR(160) NOT NULL,
    description TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (company_id, sku)
);

CREATE TABLE imports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES companies(id),
    uploaded_by UUID REFERENCES app_users(id),
    original_filename VARCHAR(255) NOT NULL,
    file_sha256 CHAR(64) NOT NULL,
    status VARCHAR(30) NOT NULL CHECK (status IN ('RECEIVED', 'VALIDATING', 'READY', 'CONFIRMED', 'FAILED')),
    row_count INTEGER NOT NULL DEFAULT 0 CHECK (row_count >= 0),
    issue_count INTEGER NOT NULL DEFAULT 0 CHECK (issue_count >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE movements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES companies(id),
    import_id UUID NOT NULL REFERENCES imports(id),
    material_id UUID NOT NULL REFERENCES materials(id),
    warehouse_id UUID REFERENCES warehouses(id),
    source_line INTEGER NOT NULL CHECK (source_line > 0),
    quantity NUMERIC(20, 6) NOT NULL,
    unit_value NUMERIC(20, 6),
    movement_at TIMESTAMPTZ,
    movement_type VARCHAR(100),
    source_document VARCHAR(180),
    source_status VARCHAR(100),
    raw_record JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (import_id, source_line)
);

CREATE TABLE audits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES companies(id),
    import_id UUID NOT NULL REFERENCES imports(id),
    ruleset_version VARCHAR(40) NOT NULL,
    status VARCHAR(30) NOT NULL CHECK (status IN ('QUEUED', 'RUNNING', 'COMPLETED', 'FAILED')),
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE occurrences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES companies(id),
    audit_id UUID NOT NULL REFERENCES audits(id),
    movement_id UUID REFERENCES movements(id),
    type VARCHAR(100) NOT NULL,
    risk VARCHAR(20) NOT NULL CHECK (risk IN ('HIGH', 'MEDIUM', 'LOW')),
    status VARCHAR(40) NOT NULL DEFAULT 'NEW'
        CHECK (status IN ('NEW', 'INVESTIGATING', 'PHYSICAL_CHECK', 'CORRECTION_APPROVED', 'RESOLVED', 'DISMISSED')),
    reason TEXT NOT NULL,
    recommendation TEXT,
    assigned_to UUID REFERENCES app_users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE occurrence_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES companies(id),
    occurrence_id UUID NOT NULL REFERENCES occurrences(id),
    actor_id UUID REFERENCES app_users(id),
    action VARCHAR(80) NOT NULL,
    justification TEXT,
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_materials_company_sku ON materials(company_id, sku);
CREATE INDEX idx_movements_company_date ON movements(company_id, movement_at);
CREATE INDEX idx_occurrences_company_status ON occurrences(company_id, status);
CREATE INDEX idx_occurrences_audit ON occurrences(audit_id);
CREATE INDEX idx_history_occurrence_time ON occurrence_history(occurrence_id, created_at);

