BEGIN;

CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;

-- Accept pgvector already installed in public as well as Supabase's extensions schema.
SET LOCAL search_path = public, extensions;

CREATE TABLE public.schemes (
    id TEXT PRIMARY KEY CHECK (id ~ '^[a-z0-9-]+$'),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    name JSONB NOT NULL CHECK (jsonb_typeof(name) = 'object' AND name ?& ARRAY['en', 'hi', 'pa']),
    short_summary JSONB NOT NULL CHECK (
        jsonb_typeof(short_summary) = 'object' AND short_summary ?& ARRAY['en', 'hi', 'pa']
    ),
    benefit_summary JSONB NOT NULL CHECK (
        jsonb_typeof(benefit_summary) = 'object' AND benefit_summary ?& ARRAY['en', 'hi', 'pa']
    ),
    apply_url TEXT,
    department TEXT,

    -- NULL means this rule does not restrict eligibility.
    eligible_states TEXT[],
    min_land_acres NUMERIC(10, 2) CHECK (min_land_acres >= 0),
    max_land_acres NUMERIC(10, 2) CHECK (max_land_acres >= 0),
    eligible_crops TEXT[],
    requires_land_ownership BOOLEAN,
    excludes_income_tax_payers BOOLEAN,
    excludes_govt_employees BOOLEAN,
    extra_rules JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(extra_rules) = 'object'),
    required_documents JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(required_documents) = 'array'),

    source_name TEXT NOT NULL,
    source_url TEXT,
    verified_at DATE NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CHECK (min_land_acres <= max_land_acres)
);

CREATE INDEX schemes_is_active_idx ON public.schemes (is_active);

CREATE TABLE public.scheme_chunks (
    id TEXT PRIMARY KEY,
    scheme_id TEXT NOT NULL REFERENCES public.schemes (id) ON DELETE CASCADE,
    section TEXT NOT NULL CHECK (section IN ('overview', 'eligibility', 'benefit', 'documents', 'application', 'faq')),
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    source_ref TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    embedding vector(768) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX scheme_chunks_scheme_id_idx ON public.scheme_chunks (scheme_id);

CREATE INDEX scheme_chunks_embedding_hnsw_idx
    ON public.scheme_chunks
    USING hnsw (embedding vector_cosine_ops)
    WITH (m = 16, ef_construction = 64);

-- The backend uses a PostgreSQL connection. No client Data API policies are granted.
ALTER TABLE public.schemes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scheme_chunks ENABLE ROW LEVEL SECURITY;

COMMIT;
