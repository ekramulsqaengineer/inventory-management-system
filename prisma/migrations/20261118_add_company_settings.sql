-- =============================================================
-- Migration: Company Profile & Branding Settings
-- Creates a singleton CompanySettings table used to persist the
-- entire application's company profile, branding, financial,
-- invoice and copyright configuration.
-- Safe to re-run: uses CREATE TABLE IF NOT EXISTS / ON CONFLICT.
-- =============================================================

CREATE TABLE IF NOT EXISTS "CompanySettings" (
    id                              text PRIMARY KEY DEFAULT 'default',

    -- Company Profile
    company_name                    varchar(255) NOT NULL DEFAULT 'Inventory Management System',
    company_legal_name              text,
    logo_path                       text,
    company_email                   varchar(255),
    contact_person                  varchar(255),
    business_registration_number    varchar(100),
    tax_registration_number         varchar(100),
    website                         varchar(255),

    -- Contact Information
    phone                           varchar(50),
    alt_phone                       varchar(50),

    -- Address Information
    address                         text,
    city                            varchar(100),
    state                           varchar(100),
    country                         varchar(100) NOT NULL DEFAULT 'Bangladesh',
    postal_code                     varchar(20),

    -- Financial & Regional Settings
    tax_rate                        double precision NOT NULL DEFAULT 0,
    currency                        varchar(3) NOT NULL DEFAULT 'BDT',
    timezone                        varchar(60) NOT NULL DEFAULT 'Asia/Dhaka',
    date_format                     varchar(20) NOT NULL DEFAULT 'DD/MM/YYYY',
    number_format                   varchar(10) NOT NULL DEFAULT 'en-BD',
    financial_year_start            varchar(5) NOT NULL DEFAULT '04-01',

    -- Invoice & Document Settings
    invoice_prefix                  varchar(20) NOT NULL DEFAULT 'INV-',
    purchase_order_prefix           varchar(20) NOT NULL DEFAULT 'PO-',
    grn_prefix                      varchar(20) NOT NULL DEFAULT 'GRN-',
    invoice_footer                  text,
    terms_conditions                text,
    signatory_name                  varchar(255),
    signatory_designation           varchar(255),

    -- Copyright & Footer Settings
    copyright_text                  text,
    copyright_year                  integer NOT NULL DEFAULT 2026,
    footer_message                  text,
    footer_link                     text,
    show_logo_in_footer             boolean NOT NULL DEFAULT true,
    show_copyright                  boolean NOT NULL DEFAULT true,

    created_at                      timestamp without time zone NOT NULL DEFAULT now(),
    updated_at                      timestamp without time zone NOT NULL DEFAULT now()
);

-- Seed the singleton row with defaults (only if missing — never overwrites)
INSERT INTO "CompanySettings" (id) VALUES ('default')
ON CONFLICT (id) DO NOTHING;
