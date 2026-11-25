import { NextResponse } from "next/server";
import { Pool } from "pg";
import { CompanySettingsUpdateSchema } from "@/lib/validations";
import { jsonError, requireAuthAndPermission } from "@/lib/api-helpers";
import type { CompanySettingsData } from "@/lib/company-settings";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const SINGLETON_ID = "default";

function rowToSettingsData(row: any): CompanySettingsData {
  return {
    companyName: row.company_name,
    companyLegalName: row.company_legal_name,
    logoPath: row.logo_path,
    companyEmail: row.company_email,
    contactPerson: row.contact_person,
    businessRegistrationNumber: row.business_registration_number,
    taxRegistrationNumber: row.tax_registration_number,
    website: row.website,

    phone: row.phone,
    altPhone: row.alt_phone,

    address: row.address,
    city: row.city,
    state: row.state,
    country: row.country,
    postalCode: row.postal_code,

    taxRate: Number(row.tax_rate ?? 0),
    currency: row.currency,
    timezone: row.timezone,
    dateFormat: row.date_format,
    numberFormat: row.number_format,
    financialYearStart: row.financial_year_start,

    invoicePrefix: row.invoice_prefix,
    purchaseOrderPrefix: row.purchase_order_prefix,
    grnPrefix: row.grn_prefix,
    invoiceFooter: row.invoice_footer,
    termsConditions: row.terms_conditions,
    signatoryName: row.signatory_name,
    signatoryDesignation: row.signatory_designation,

    copyrightText: row.copyright_text,
    copyrightYear: row.copyright_year,
    footerMessage: row.footer_message,
    footerLink: row.footer_link,
    showLogoInFooter: Boolean(row.show_logo_in_footer),
    showCopyright: Boolean(row.show_copyright),
  };
}

async function ensureSingleton(): Promise<void> {
  await pool.query('INSERT INTO "CompanySettings" (id) VALUES ($1) ON CONFLICT (id) DO NOTHING', [SINGLETON_ID]);
}

async function readSettings(): Promise<CompanySettingsData> {
  await ensureSingleton();
  const result = await pool.query('SELECT * FROM "CompanySettings" WHERE id = $1', [SINGLETON_ID]);
  return rowToSettingsData(result.rows[0]);
}

export async function GET(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const settings = await readSettings();
    return NextResponse.json({ success: true, settings });
  } catch (error: any) {
    console.error("Settings GET error:", error);
    return jsonError(error);
  }
}

export async function PUT(request: Request) {
  try {
    const auth = await requireAuthAndPermission(request);
    if (!auth.ok) return auth.response;

    const body = await request.json();
    const result = CompanySettingsUpdateSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues.map((e) => e.message).join(", ") },
        { status: 400 }
      );
    }
    const data = result.data;

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const update = await client.query(
        `UPDATE "CompanySettings" SET
           company_name = $1,
           company_legal_name = $2,
           company_email = $3,
           contact_person = $4,
           business_registration_number = $5,
           tax_registration_number = $6,
           website = $7,
           phone = $8,
           alt_phone = $9,
           address = $10,
           city = $11,
           state = $12,
           country = $13,
           postal_code = $14,
           tax_rate = $15,
           currency = $16,
           timezone = $17,
           date_format = $18,
           number_format = $19,
           financial_year_start = $20,
           invoice_prefix = $21,
           purchase_order_prefix = $22,
           grn_prefix = $23,
           invoice_footer = $24,
           terms_conditions = $25,
           signatory_name = $26,
           signatory_designation = $27,
           copyright_text = $28,
           copyright_year = $29,
           footer_message = $30,
           footer_link = $31,
           show_logo_in_footer = $32,
           show_copyright = $33,
           updated_at = NOW()
         WHERE id = $34
         RETURNING *`,
        [
          data.companyName,
          data.companyLegalName ?? null,
          data.companyEmail ?? null,
          data.contactPerson ?? null,
          data.businessRegistrationNumber ?? null,
          data.taxRegistrationNumber ?? null,
          data.website ?? null,
          data.phone ?? null,
          data.altPhone ?? null,
          data.address ?? null,
          data.city ?? null,
          data.state ?? null,
          data.country,
          data.postalCode ?? null,
          data.taxRate,
          data.currency,
          data.timezone,
          data.dateFormat,
          data.numberFormat,
          data.financialYearStart,
          data.invoicePrefix,
          data.purchaseOrderPrefix,
          data.grnPrefix,
          data.invoiceFooter ?? null,
          data.termsConditions ?? null,
          data.signatoryName ?? null,
          data.signatoryDesignation ?? null,
          data.copyrightText ?? null,
          data.copyrightYear,
          data.footerMessage ?? null,
          data.footerLink ?? null,
          data.showLogoInFooter,
          data.showCopyright,
          SINGLETON_ID,
        ]
      );
      await client.query(
        `INSERT INTO "AuditLog" (action, entity_type, entity_id, user_id, details) VALUES ($1, $2, $3, $4, $5::jsonb)`,
        ["UPDATE", "CompanySettings", SINGLETON_ID, auth.actorUserId, JSON.stringify({ fieldsUpdated: Object.keys(data) })]
      );
      await client.query("COMMIT");
      const settings = rowToSettingsData(update.rows[0]);
      return NextResponse.json({ success: true, settings });
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error("Settings PUT error:", error);
    return jsonError(error);
  }
}
