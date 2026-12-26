import { type Prisma, PrismaClient, GovernmentFeeMode, PackageKind, PackageTierCode } from "@prisma/client";
import argon2 from "argon2";
import { buildPermissionCatalogue, STARTER_ROLES } from "../src/lib/permissions";

const prisma = new PrismaClient();

type SeedService = {
  slug: string;
  name: string;
  category: string;
  shortDescription: string;
  cost: number;
  governmentFeeMode: GovernmentFeeMode;
  governmentFee?: number;
  governmentFeeMin?: number;
  governmentFeeMax?: number;
  governmentFeeNote?: string;
  salePrice?: number;
};

const categories = [
  { name: "Business Registration", slug: "business-registration", description: "Entity setup, MSME, startup recognition and digital signature support." },
  { name: "GST & Tax Services", slug: "gst-tax-services", description: "GST applicability review and GST registration assistance." },
  { name: "Food & FSSAI", slug: "food-fssai", description: "FSSAI registration and licence application assistance." },
  { name: "Brand & Trademark", slug: "brand-trademark", description: "Trademark application support for brand protection." },
  { name: "Import & Export", slug: "import-export", description: "IEC and APEDA e-RCMC application assistance." },
  { name: "ISO & Certification", slug: "iso-certification", description: "ISO, HACCP and related certification coordination." },
  { name: "Website & Digital Services", slug: "website-digital-services", description: "Business website, Google profile and digital presence services." },
  { name: "Business Reports & Documentation", slug: "business-reports", description: "Project reports and business or company profiles." },
  { name: "Compliance & Annual Filings", slug: "compliance-annual-filings", description: "Recurring compliance and annual filing support." },
  { name: "Other services", slug: "other-services", description: "Additional services added by the admin team." },
];

const services: SeedService[] = [
  { slug: "business-structure-assessment", name: "Business structure assessment", category: "business-registration", shortDescription: "Review the suitable business structure based on the proposed activity and ownership.", cost: 2000, governmentFeeMode: "FIXED", governmentFee: 0, governmentFeeNote: "Not applicable." },
  { slug: "private-limited-company-incorporation", name: "Private Limited Company incorporation", category: "business-registration", shortDescription: "Preparation and filing coordination for a Private Limited Company.", cost: 8500, governmentFeeMode: "FIXED", governmentFee: 2000, salePrice: 7999 },
  { slug: "llp-incorporation", name: "Limited Liability Partnership (LLP) incorporation", category: "business-registration", shortDescription: "Preparation and filing coordination for an LLP.", cost: 8500, governmentFeeMode: "FIXED", governmentFee: 2000, salePrice: 6999 },
  { slug: "udyam-msme-registration", name: "Udyam / MSME registration assistance", category: "business-registration", shortDescription: "Support with the official Udyam registration process for eligible enterprises.", cost: 500, governmentFeeMode: "FIXED", governmentFee: 0, governmentFeeNote: "Not applicable.", salePrice: 799 },
  { slug: "startup-india-dpiit", name: "Startup India DPIIT recognition", category: "business-registration", shortDescription: "Eligibility review and application assistance for eligible startups.", cost: 1000, governmentFeeMode: "FIXED", governmentFee: 0, governmentFeeNote: "Not applicable.", salePrice: 2999 },
  { slug: "digital-signature-certificate", name: "Digital Signature Certificate (DSC)", category: "business-registration", shortDescription: "Assistance with obtaining a DSC for authorised applicants.", cost: 1000, governmentFeeMode: "FIXED", governmentFee: 1400, salePrice: 1499 },
  { slug: "gst-applicability-assessment", name: "GST applicability assessment", category: "gst-tax-services", shortDescription: "Review whether GST registration may be required for the business activity and transaction model.", cost: 100, governmentFeeMode: "FIXED", governmentFee: 0, governmentFeeNote: "Not applicable." },
  { slug: "gst-registration", name: "GST registration", category: "gst-tax-services", shortDescription: "Preparation and submission assistance for GST registration.", cost: 400, governmentFeeMode: "FIXED", governmentFee: 0, governmentFeeNote: "Not applicable.", salePrice: 1499 },
  { slug: "fssai-basic-registration", name: "FSSAI Basic Registration", category: "food-fssai", shortDescription: "Application assistance for the applicable Basic Registration category.", cost: 1400, governmentFeeMode: "FIXED", governmentFee: 100, salePrice: 1499 },
  { slug: "fssai-state-licence", name: "FSSAI State Licence", category: "food-fssai", shortDescription: "Application assistance for the applicable State Licence category.", cost: 4000, governmentFeeMode: "RANGE", governmentFeeMin: 2000, governmentFeeMax: 5000, governmentFeeNote: "Government fee depends on the applicable State Licence category.", salePrice: 3499 },
  { slug: "fssai-central-licence", name: "FSSAI Central Licence", category: "food-fssai", shortDescription: "Application assistance for the applicable Central Licence category.", cost: 6000, governmentFeeMode: "FIXED", governmentFee: 8850, salePrice: 5999 },
  { slug: "trademark-application-one-class", name: "Trademark application - one class", category: "brand-trademark", shortDescription: "Preparation and filing assistance for a trademark application in one class.", cost: 4000, governmentFeeMode: "FIXED", governmentFee: 4500, governmentFeeNote: "Government filing fee can vary by applicant category.", salePrice: 2499 },
  { slug: "import-export-code", name: "Import Export Code (IEC)", category: "import-export", shortDescription: "Application assistance for IEC through the DGFT process.", cost: 1000, governmentFeeMode: "FIXED", governmentFee: 500, salePrice: 2499 },
  { slug: "ice-gate-registration", name: "Ice Gate Registration", category: "import-export", shortDescription: "Assistance with registration on the ICEGATE customs portal.", cost: 3540, governmentFeeMode: "FIXED", governmentFee: 0, governmentFeeNote: "Not applicable." },
  { slug: "apeda-e-rcmc", name: "APEDA e-RCMC", category: "import-export", shortDescription: "Application assistance for eligible APEDA-scheduled products and exporters.", cost: 6000, governmentFeeMode: "FIXED", governmentFee: 5900, salePrice: 4999 },
  { slug: "iso-9001", name: "ISO 9001 - Quality Management System", category: "iso-certification", shortDescription: "Readiness support and coordination with a certification body for ISO 9001.", cost: 1500, governmentFeeMode: "FIXED", governmentFee: 0, governmentFeeNote: "Not applicable.", salePrice: 5999 },
  { slug: "iso-22000", name: "ISO 22000 - Food Safety Management System", category: "iso-certification", shortDescription: "Readiness support and coordination with a certification body for ISO 22000.", cost: 4800, governmentFeeMode: "FIXED", governmentFee: 0, governmentFeeNote: "Not applicable.", salePrice: 8999 },
  { slug: "iso-27001", name: "ISO 27001 - Information Security Management System", category: "iso-certification", shortDescription: "Readiness support and coordination with a certification body for ISO 27001.", cost: 8000, governmentFeeMode: "FIXED", governmentFee: 0, governmentFeeNote: "Not applicable.", salePrice: 14999 },
  { slug: "iso-15189", name: "ISO 15189 - Medical Laboratories", category: "iso-certification", shortDescription: "Readiness support for medical laboratory quality and competence requirements.", cost: 3500, governmentFeeMode: "FIXED", governmentFee: 0, governmentFeeNote: "Not applicable." },
  { slug: "iso-22716", name: "ISO 22716 - Cosmetics GMP", category: "iso-certification", shortDescription: "Readiness support for Good Manufacturing Practices in cosmetics.", cost: 3500, governmentFeeMode: "FIXED", governmentFee: 0, governmentFeeNote: "Not applicable." },
  { slug: "haccp-readiness", name: "HACCP readiness & certification coordination", category: "iso-certification", shortDescription: "Process and document readiness coordination for HACCP requirements.", cost: 3500, governmentFeeMode: "FIXED", governmentFee: 0, governmentFeeNote: "Not applicable." },
  { slug: "three-page-website", name: "3-page responsive business website", category: "website-digital-services", shortDescription: "Standard website with Home, About Us and Products / Services pages.", cost: 20000, governmentFeeMode: "FIXED", governmentFee: 0, governmentFeeNote: "Not applicable." },
  { slug: "website-enquiry-form", name: "Website contact / enquiry form", category: "website-digital-services", shortDescription: "Contact section and enquiry form setup within the agreed website scope.", cost: 10000, governmentFeeMode: "FIXED", governmentFee: 0, governmentFeeNote: "Not applicable." },
  { slug: "whatsapp-button", name: "WhatsApp button integration", category: "website-digital-services", shortDescription: "Click-to-chat WhatsApp button integration on the website.", cost: 3000, governmentFeeMode: "FIXED", governmentFee: 0, governmentFeeNote: "Not applicable." },
  { slug: "basic-on-page-seo", name: "Basic on-page SEO setup", category: "website-digital-services", shortDescription: "Basic page titles and on-page setup for up to 5 pages, then ₹2,000 per additional page; not an ongoing SEO campaign.", cost: 12000, governmentFeeMode: "FIXED", governmentFee: 0, governmentFeeNote: "Not applicable." },
  { slug: "google-business-profile-setup", name: "Google Business Profile setup", category: "website-digital-services", shortDescription: "Creation / setup assistance for one eligible business location or service area.", cost: 5500, governmentFeeMode: "FIXED", governmentFee: 0, governmentFeeNote: "Not applicable." },
  { slug: "google-business-profile-claim", name: "Google Business Profile claim assistance", category: "website-digital-services", shortDescription: "Assistance claiming or managing an existing eligible business profile.", cost: 5500, governmentFeeMode: "FIXED", governmentFee: 0, governmentFeeNote: "Not applicable." },
  { slug: "google-business-profile-verification", name: "Google Business Profile verification guidance", category: "website-digital-services", shortDescription: "Guidance through the verification method offered by Google; verification is controlled by Google.", cost: 3000, governmentFeeMode: "FIXED", governmentFee: 0, governmentFeeNote: "Not applicable." },
  { slug: "website-policy-checklist", name: "Website policy & consumer information checklist", category: "website-digital-services", shortDescription: "Checklist for basic website business disclosures and consumer information; not a legal opinion.", cost: 10000, governmentFeeMode: "FIXED", governmentFee: 0, governmentFeeNote: "Not applicable." },
  { slug: "ai-chatbot-integration", name: "AI chatbot integration", category: "website-digital-services", shortDescription: "Integration of an AI-powered chatbot on the business website using customer-approved business information.", cost: 10000, governmentFeeMode: "FIXED", governmentFee: 0, governmentFeeNote: "Not applicable." },
  { slug: "project-report-preparation", name: "Project report preparation", category: "business-reports", shortDescription: "Preparation of an agreed project report based on customer-provided business and financial information.", cost: 15000, governmentFeeMode: "FIXED", governmentFee: 0, governmentFeeNote: "Not applicable.", salePrice: 4999 },
  { slug: "business-profile-preparation", name: "Business profile preparation", category: "business-reports", shortDescription: "Preparation of a concise business profile for presentations or business use.", cost: 25000, governmentFeeMode: "FIXED", governmentFee: 0, governmentFeeNote: "Not applicable." },
  { slug: "company-profile-preparation", name: "Company profile preparation", category: "business-reports", shortDescription: "Preparation of a company introduction and capability profile.", cost: 15000, governmentFeeMode: "FIXED", governmentFee: 0, governmentFeeNote: "Not applicable." },
];

const industries = [
  { slug: "food-manufacturing", name: "Food Manufacturing & Packaged Food", description: "Starter bundles for eligible food manufacturers and packaged-food businesses." },
  { slug: "restaurant-cloud-kitchen", name: "Restaurant, Cafe & Cloud Kitchen", description: "Starter bundles for restaurants, cafes and cloud kitchens." },
  { slug: "ecommerce-d2c", name: "E-commerce & D2C", description: "Starter bundles for online and direct-to-consumer brands." },
  { slug: "textile-apparel", name: "Textile, Garment & Apparel", description: "Starter bundles for textile, garment and apparel businesses." },
  { slug: "it-software-agency", name: "IT, Software & Digital Agency", description: "Starter bundles for IT, software and digital agencies." },
  { slug: "industrial-manufacturing", name: "Industrial & General Manufacturing", description: "Starter bundles for manufacturing businesses." },
  { slug: "trading-distribution", name: "Trading, Wholesale & Distribution", description: "Starter bundles for trading and distribution businesses." },
  { slug: "healthcare-pharmacy", name: "Healthcare, Pharmacy & Medical", description: "Starter bundles for healthcare and diagnostic businesses." },
  { slug: "construction-contractors", name: "Construction & Contractors", description: "Starter bundles for contractors and project-based businesses." },
  { slug: "education-training", name: "Education, Coaching & Training", description: "Starter bundles for coaching, training and education businesses." },
  { slug: "cosmetics-beauty", name: "Cosmetics & Beauty Products", description: "Starter bundles for cosmetics and beauty brands." },
  { slug: "agriculture-agribusiness", name: "Agriculture & Agri-business", description: "Starter bundles for agri-food processors and agriculture businesses." },
];

const packageCompositions: Record<string, Record<string, string[]>> = {
  "food-manufacturing": {
    BASIC: ["udyam-msme-registration", "gst-applicability-assessment", "gst-registration", "fssai-basic-registration"],
    GROWTH: ["udyam-msme-registration", "gst-applicability-assessment", "gst-registration", "fssai-basic-registration", "trademark-application-one-class", "iso-22000"],
    ULTIMATE: ["udyam-msme-registration", "gst-applicability-assessment", "gst-registration", "fssai-basic-registration", "trademark-application-one-class", "iso-22000", "import-export-code", "ice-gate-registration", "apeda-e-rcmc", "haccp-readiness"],
  },
  "restaurant-cloud-kitchen": {
    BASIC: ["udyam-msme-registration", "gst-applicability-assessment", "gst-registration", "fssai-basic-registration"],
    GROWTH: ["udyam-msme-registration", "gst-applicability-assessment", "gst-registration", "fssai-basic-registration", "iso-22000", "haccp-readiness"],
    ULTIMATE: ["udyam-msme-registration", "gst-applicability-assessment", "gst-registration", "fssai-basic-registration", "iso-22000", "haccp-readiness", "three-page-website", "website-enquiry-form", "whatsapp-button", "google-business-profile-setup"],
  },
  "ecommerce-d2c": {
    BASIC: ["udyam-msme-registration", "gst-applicability-assessment", "gst-registration"],
    GROWTH: ["udyam-msme-registration", "gst-applicability-assessment", "gst-registration", "trademark-application-one-class", "three-page-website", "whatsapp-button"],
    ULTIMATE: ["udyam-msme-registration", "gst-applicability-assessment", "gst-registration", "trademark-application-one-class", "three-page-website", "whatsapp-button", "basic-on-page-seo", "website-policy-checklist", "ai-chatbot-integration"],
  },
  "textile-apparel": {
    BASIC: ["udyam-msme-registration", "gst-applicability-assessment", "gst-registration"],
    GROWTH: ["udyam-msme-registration", "gst-applicability-assessment", "gst-registration", "trademark-application-one-class", "iso-9001"],
    ULTIMATE: ["udyam-msme-registration", "gst-applicability-assessment", "gst-registration", "trademark-application-one-class", "iso-9001", "import-export-code", "ice-gate-registration", "digital-signature-certificate", "three-page-website", "whatsapp-button"],
  },
  "it-software-agency": {
    BASIC: ["udyam-msme-registration", "gst-applicability-assessment", "gst-registration"],
    GROWTH: ["udyam-msme-registration", "gst-applicability-assessment", "gst-registration", "startup-india-dpiit", "trademark-application-one-class"],
    ULTIMATE: ["udyam-msme-registration", "gst-applicability-assessment", "gst-registration", "startup-india-dpiit", "trademark-application-one-class", "iso-27001", "three-page-website", "website-enquiry-form", "whatsapp-button", "ai-chatbot-integration"],
  },
  "industrial-manufacturing": {
    BASIC: ["udyam-msme-registration", "gst-applicability-assessment", "gst-registration"],
    GROWTH: ["udyam-msme-registration", "gst-applicability-assessment", "gst-registration", "iso-9001", "company-profile-preparation"],
    ULTIMATE: ["udyam-msme-registration", "gst-applicability-assessment", "gst-registration", "iso-9001", "company-profile-preparation", "import-export-code", "ice-gate-registration", "digital-signature-certificate", "project-report-preparation"],
  },
  "trading-distribution": {
    BASIC: ["udyam-msme-registration", "gst-applicability-assessment", "gst-registration"],
    GROWTH: ["udyam-msme-registration", "gst-applicability-assessment", "gst-registration", "trademark-application-one-class", "digital-signature-certificate"],
    ULTIMATE: ["udyam-msme-registration", "gst-applicability-assessment", "gst-registration", "trademark-application-one-class", "digital-signature-certificate", "import-export-code", "ice-gate-registration", "three-page-website", "whatsapp-button", "basic-on-page-seo"],
  },
  "healthcare-pharmacy": {
    BASIC: ["business-structure-assessment", "udyam-msme-registration", "gst-applicability-assessment", "gst-registration", "digital-signature-certificate"],
    GROWTH: ["business-structure-assessment", "udyam-msme-registration", "gst-applicability-assessment", "gst-registration", "digital-signature-certificate", "trademark-application-one-class", "iso-15189"],
    ULTIMATE: ["business-structure-assessment", "udyam-msme-registration", "gst-applicability-assessment", "gst-registration", "digital-signature-certificate", "trademark-application-one-class", "iso-15189", "three-page-website", "website-enquiry-form", "whatsapp-button", "google-business-profile-setup"],
  },
  "construction-contractors": {
    BASIC: ["udyam-msme-registration", "gst-applicability-assessment", "gst-registration"],
    GROWTH: ["udyam-msme-registration", "gst-applicability-assessment", "gst-registration", "digital-signature-certificate", "company-profile-preparation"],
    ULTIMATE: ["udyam-msme-registration", "gst-applicability-assessment", "gst-registration", "digital-signature-certificate", "company-profile-preparation", "project-report-preparation", "three-page-website", "website-enquiry-form", "whatsapp-button"],
  },
  "education-training": {
    BASIC: ["udyam-msme-registration", "gst-applicability-assessment", "gst-registration"],
    GROWTH: ["udyam-msme-registration", "gst-applicability-assessment", "gst-registration", "trademark-application-one-class", "company-profile-preparation"],
    ULTIMATE: ["udyam-msme-registration", "gst-applicability-assessment", "gst-registration", "trademark-application-one-class", "company-profile-preparation", "three-page-website", "website-enquiry-form", "whatsapp-button", "basic-on-page-seo", "google-business-profile-setup"],
  },
  "cosmetics-beauty": {
    BASIC: ["udyam-msme-registration", "gst-applicability-assessment", "gst-registration"],
    GROWTH: ["udyam-msme-registration", "gst-applicability-assessment", "gst-registration", "trademark-application-one-class", "iso-22716"],
    ULTIMATE: ["udyam-msme-registration", "gst-applicability-assessment", "gst-registration", "trademark-application-one-class", "iso-22716", "three-page-website", "website-enquiry-form", "whatsapp-button", "google-business-profile-setup", "ai-chatbot-integration"],
  },
  "agriculture-agribusiness": {
    BASIC: ["udyam-msme-registration", "gst-applicability-assessment", "gst-registration"],
    GROWTH: ["udyam-msme-registration", "gst-applicability-assessment", "gst-registration", "import-export-code", "ice-gate-registration", "apeda-e-rcmc"],
    ULTIMATE: ["udyam-msme-registration", "gst-applicability-assessment", "gst-registration", "import-export-code", "ice-gate-registration", "apeda-e-rcmc", "fssai-basic-registration", "iso-22000", "haccp-readiness", "project-report-preparation"],
  },
};

const technoAdds = ["three-page-website", "website-enquiry-form", "whatsapp-button", "google-business-profile-setup"];

const csPackages = [
  { slug: "cs-llp-annual", name: "LLP Annual Compliance", cost: 12000, note: "Accounting & Bookkeeping (up to 100 transactions); Form 11; Form 8; Form 3; Income Tax Return.", legacyServices: ["llp-incorporation", "company-profile-preparation"] },
  { slug: "cs-pvt-initial", name: "Private Limited Initial Compliance", cost: 5500, note: "Within 30 days. Form ADT-01 Auditor Appointment (fees included); Form INC-20A Commencement of Business; Share Certificates for Shareholders.", legacyServices: ["private-limited-company-incorporation", "digital-signature-certificate"] },
  { slug: "cs-pvt-annual", name: "Private Limited Annual Compliance", cost: 15000, note: "Annual compliance up to 150 bank transactions. Board, AGM and EGM notices and minutes; AOC-04 financial statements; MGT-07 annual return; statutory registers; MBP-01 director disclosure; DIR-08 non-disqualification; balance sheet, P&L, audit and director reports; Income Tax Return; DIR-3 KYC.", legacyServices: ["private-limited-company-incorporation", "company-profile-preparation"] },
  { slug: "cs-gst-basic", name: "GST Returns Basic", cost: 5500, note: "GST NIL Returns for 12 months.", legacyServices: ["gst-registration"] },
  { slug: "cs-gst-enhanced", name: "GST Returns Enhanced", cost: 10000, note: "12 months. Monthly GSTR-3B and GSTR-1/GSTR-4, GST computation, challan assistance, 24 returns, up to 150 combined B2B and B2C entries per year.", legacyServices: ["gst-registration", "gst-applicability-assessment"] },
  { slug: "cs-gst-ultimate", name: "GST Returns Ultimate", cost: 15000, note: "12 months. Monthly GSTR-3B and GSTR-1/GSTR-4, GST computation, challan assistance, 24 returns, 50 B2B and 250 B2C entries per year.", legacyServices: ["gst-registration", "gst-applicability-assessment"] },
];

const workflowStages = {
  msme: [
    ["Order Confirmed", "ORDER_CONFIRMATION"],
    ["Business Information", "DATA_COLLECTION"],
    ["Document Collection", "DOCUMENT_COLLECTION"],
    ["Document Verification", "INTERNAL_DOCUMENT_REVIEW"],
    ["Application Preparation", "APPLICATION_PREPARATION"],
    ["Application Submission", "APPLICATION_SUBMISSION"],
    ["Acknowledgement Received", "ACKNOWLEDGEMENT_RECEIVED"],
    ["Registration Completed", "COMPLETED"],
  ],
  gst: [
    ["Order Confirmation", "ORDER_CONFIRMATION"],
    ["Business Data Collection", "DATA_COLLECTION"],
    ["Document Collection", "DOCUMENT_COLLECTION"],
    ["Verification", "INTERNAL_DOCUMENT_REVIEW"],
    ["Application Preparation", "APPLICATION_PREPARATION"],
    ["Customer Approval", "CUSTOMER_APPROVAL"],
    ["Application Submission", "APPLICATION_SUBMISSION"],
    ["ARN Received", "ACKNOWLEDGEMENT_RECEIVED"],
    ["Government Processing", "AUTHORITY_PROCESSING"],
    ["GSTIN Received", "CERTIFICATE_RECEIVED"],
    ["Registration Certificate Delivered", "COMPLETED"],
  ],
  gstReturns: [
    ["Collect sales and purchase information", "DATA_COLLECTION"],
    ["Collect supporting invoices", "DOCUMENT_COLLECTION"],
    ["Internal review", "INTERNAL_DOCUMENT_REVIEW"],
    ["GST computation", "APPLICATION_PREPARATION"],
    ["Customer approval", "CUSTOMER_APPROVAL"],
    ["Payment of tax, where required", "GOVERNMENT_FEE_PAYMENT"],
    ["Filing of configured returns", "APPLICATION_SUBMISSION"],
    ["ARN / filing acknowledgement", "ACKNOWLEDGEMENT_RECEIVED"],
    ["Filed return copy delivered", "COMPLETED"],
  ],
} as const;

async function seedForm(
  slug: string,
  name: string,
  description: string,
  fields: readonly (readonly [string, string, "TEXT" | "LONG_TEXT" | "NUMBER" | "EMAIL" | "MOBILE" | "DATE" | "DROPDOWN" | "MULTI_SELECT" | "RADIO" | "CHECKBOX" | "FILE" | "ADDRESS" | "REPEATABLE" | "CONDITIONAL_SECTION", boolean, readonly string[] | null])[],
) {
  const form = await prisma.dynamicForm.upsert({
    where: { slug },
    update: { name, description, status: "PUBLISHED" },
    create: { name, slug, description, status: "PUBLISHED" },
  });
  const existingFields = await prisma.formField.count({ where: { formId: form.id } });
  if (existingFields === 0) {
    for (const [index, field] of fields.entries()) {
      await prisma.formField.create({
        data: {
          formId: form.id,
          fieldKey: field[0],
          label: field[1],
          fieldType: field[2],
          required: field[3],
          sortOrder: index + 1,
          optionsJson: field[4] ? [...field[4]] : undefined,
        },
      });
    }
  }
  return form;
}

async function seedWorkflow(slug: string, name: string, stages: readonly (readonly [string, string])[]) {
  const template = await prisma.workflowTemplate.upsert({
    where: { slug },
    update: { name, status: "PUBLISHED" },
    create: { name, slug, description: `${name} example workflow. Admin can edit stages without code changes.`, status: "PUBLISHED" },
  });
  let version = await prisma.workflowVersion.findFirst({ where: { templateId: template.id, versionNumber: 1 } });
  if (!version) {
    version = await prisma.workflowVersion.create({
      data: { templateId: template.id, versionNumber: 1, isPublished: true, publishedAt: new Date(), notes: "Initial published version" },
    });
    for (const [index, stage] of stages.entries()) {
      await prisma.workflowStage.create({
        data: {
          versionId: version.id,
          name: stage[0],
          description: stage[0],
          sequence: index + 1,
          customerVisible: true,
          stageType: stage[1],
          acknowledgementRequired: stage[1] === "ACKNOWLEDGEMENT_RECEIVED",
          documentRequired: ["DOCUMENT_COLLECTION", "CERTIFICATE_RECEIVED", "COMPLETED"].includes(stage[1]),
          customerApprovalRequired: stage[1] === "CUSTOMER_APPROVAL",
          completionRulesJson: { requireDocuments: stage[1] === "DOCUMENT_COLLECTION" },
          checklistJson: [],
        },
      });
    }
  }
  return template.id;
}

async function main() {
  // Existing installations can sync just the catalogue without bootstrapping accounts.
  const publish = process.argv.includes("--publish-all");
  if (publish || process.argv.includes("--catalogue-only")) {
    const result = await syncCatalogue(publish);
    console.log("Catalogue updated.");
    if (result) console.log(`Published ${result.services} services and ${result.packages} packages.`);
    return;
  }

  for (const permission of buildPermissionCatalogue()) {
    await prisma.permission.upsert({
      where: { code: permission.code },
      update: { description: permission.description },
      create: permission,
    });
  }

  const permissions = await prisma.permission.findMany();
  const permissionByCode = new Map(permissions.map((item) => [item.code, item.id]));

  for (const roleDef of STARTER_ROLES) {
    const role = await prisma.role.upsert({
      where: { name: roleDef.name },
      update: { description: roleDef.description, isActive: true, isSystem: Boolean(roleDef.isSystem) },
      create: { name: roleDef.name, description: roleDef.description, isSystem: Boolean(roleDef.isSystem) },
    });
    for (const grant of roleDef.grants) {
      for (const action of grant.actions) {
        const permissionId = permissionByCode.get(`${grant.module}.${action}`);
        if (!permissionId) continue;
        await prisma.rolePermission.upsert({
          where: { roleId_permissionId: { roleId: role.id, permissionId } },
          update: { dataScope: grant.scope ?? "ALL" },
          create: { roleId: role.id, permissionId, dataScope: grant.scope ?? "ALL" },
        });
      }
    }
  }

  const department = await prisma.department.upsert({
    where: { code: "OPS" },
    update: {},
    create: { name: "Operations", code: "OPS" },
  });

  const email = process.env.SUPERADMIN_EMAIL || "admin@aarambhgrow.in";
  const password = process.env.SUPERADMIN_PASSWORD;
  if (!password) throw new Error("Set SUPERADMIN_PASSWORD before seeding");
  const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
  const admin = await prisma.user.upsert({
    where: { email },
    update: {},
    create: {
      email,
      passwordHash,
      kind: "STAFF",
      name: "Super Admin",
      status: "ACTIVE",
      departmentId: department.id,
      mfaEnabled: false,
    },
  });
  const superRole = await prisma.role.findUniqueOrThrow({ where: { name: "Super Admin" } });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: admin.id, roleId: superRole.id } },
    update: {},
    create: { userId: admin.id, roleId: superRole.id },
  });
  await prisma.employee.upsert({
    where: { userId: admin.id },
    update: { departmentId: department.id, isActive: true },
    create: { userId: admin.id, departmentId: department.id, employeeCode: "AG-ADMIN", title: "Super Admin" },
  });

  for (const [index, category] of categories.entries()) {
    await prisma.serviceCategory.upsert({
      where: { slug: category.slug },
      update: { name: category.name, description: category.description, sortOrder: index + 1 },
      create: { ...category, sortOrder: index + 1 },
    });
  }

  await seedWorkflow("msme-udyam", "MSME / Udyam Registration", workflowStages.msme);
  await seedWorkflow("gst-registration", "GST Registration", workflowStages.gst);
  const gstReturnWorkflowId = await seedWorkflow("gst-returns", "GST Returns", workflowStages.gstReturns);

  await seedForm("msme-business-information", "MSME business information", "Business information required for Udyam registration assistance.", [
    ["constitution", "Business constitution", "DROPDOWN", true, ["Proprietorship", "Partnership", "LLP", "Private Limited"]],
    ["businessName", "Business name", "TEXT", true, null],
    ["activity", "Business activity", "LONG_TEXT", true, null],
    ["address", "Business address", "ADDRESS", true, null],
    ["mobile", "Contact mobile", "MOBILE", true, null],
    ["email", "Contact email", "EMAIL", true, null],
  ]);
  await seedForm("gst-registration-information", "GST registration information", "Business and promoter information required for GST registration assistance.", [
    ["legalName", "Legal name", "TEXT", true, null],
    ["constitution", "Business constitution", "DROPDOWN", true, ["Proprietorship", "Partnership", "LLP", "Private Limited"]],
    ["pan", "PAN", "TEXT", true, null],
    ["address", "Principal place of business", "ADDRESS", true, null],
    ["activity", "Business activity", "LONG_TEXT", true, null],
    ["mobile", "Authorised mobile", "MOBILE", true, null],
    ["email", "Authorised email", "EMAIL", true, null],
  ]);
  const gstReturnForm = await seedForm("gst-return-information", "GST return information", "Sales, purchase and tax information for the selected GST return period.", [
    ["gstin", "GSTIN", "TEXT", true, null],
    ["returnType", "Return type", "DROPDOWN", true, ["GSTR-1", "GSTR-3B", "GSTR-4", "GSTR-9"]],
    ["frequency", "Filing frequency", "DROPDOWN", true, ["Monthly", "Quarterly", "Annual"]],
    ["period", "Return period", "TEXT", true, null],
    ["salesSummary", "Sales summary", "LONG_TEXT", true, null],
    ["purchaseSummary", "Purchase summary", "LONG_TEXT", false, null],
  ]);
  await prisma.workflowStage.updateMany({
    where: { stageType: "DATA_COLLECTION", version: { template: { slug: "gst-returns" } } },
    data: { formId: gstReturnForm.id },
  });

  await prisma.service.updateMany({
    where: { slug: { in: ["gst-returns-basic", "gst-returns-enhanced", "gst-return-filing"] } },
    data: { workflowTemplateId: gstReturnWorkflowId, formId: gstReturnForm.id },
  });
  await syncCatalogue();

  const defaults: Record<string, string> = {
    "company.name": "AarambhGrow Advisory Pvt. Ltd.",
    "company.email": "info@aarambhgrow.in",
    "company.phone": "+91 99987 15799",
    "company.address": "Silver Radiance 4, 813, Sarkhej - Gandhinagar Hwy, Gota, Ahmedabad, Gujarat 380060",
    "pricing.markupBps": "3000",
    "features.customPackage": "true",
    "features.coupons": "false",
    "features.passwordLogin": "true",
    "features.mobileOtp": "false",
    "features.sms": "false",
    "features.whatsapp": "false",
    "features.localTestPayments": "true",
    "razorpay.mode": "test",
    "resend.fromName": "AarambhGrow",
    "resend.fromEmail": "info@noreply.aarambhgrow.in",
    "storage.localRoot": process.env.LOCAL_STORAGE_ROOT || "./storage/private",
    "storage.maxUploadMb": "10",
    "storage.allowedMime": "application/pdf,image/jpeg,image/png,image/webp",
    "storage.imageMaxWidth": "2000",
    "storage.imageQuality": "82",
    "invoice.prefix": "AG",
  };
  for (const [key, value] of Object.entries(defaults)) {
    await prisma.setting.upsert({ where: { key }, update: {}, create: { key, value, encrypted: false } });
  }

  const events = [
    "registration.completed",
    "order.placed",
    "payment.successful",
    "payment.failed",
    "document.requested",
    "document.approved",
    "document.rejected",
    "stage.started",
    "stage.completed",
    "information.required",
    "application.submitted",
    "acknowledgement.received",
    "government.query",
    "query.answered",
    "certificate.received",
    "service.completed",
    "stage.overdue",
  ];
  for (const eventKey of events) {
    await prisma.notificationTemplate.upsert({
      where: { eventKey_channel: { eventKey, channel: "EMAIL" } },
      update: {},
      create: {
        eventKey,
        channel: "EMAIL",
        subject: "AarambhGrow update: {{service_name}}",
        body: "Hello {{customer_name}}, order {{order_id}} is now at {{current_stage}}. Acknowledgement: {{acknowledgement_number}}. Team: {{assigned_team}}. {{portal_link}}",
      },
    });
  }

  await prisma.cmsPage.upsert({
    where: { slug: "terms" },
    update: {},
    create: { slug: "terms", title: "Terms of service", body: "Services are professional assistance. Government fees are separate. Approval is not guaranteed.", status: "PUBLISHED" },
  });
  await prisma.cmsPage.upsert({
    where: { slug: "privacy" },
    update: {},
    create: { slug: "privacy", title: "Privacy policy", body: "Customer documents are stored privately and shared only with authorised AarambhGrow staff.", status: "PUBLISHED" },
  });

  await prisma.numberSequence.upsert({ where: { id: "order" }, update: {}, create: { id: "order", prefix: "AG", nextVal: 1 } });
  await prisma.numberSequence.upsert({ where: { id: "invoice" }, update: {}, create: { id: "invoice", prefix: "INV", nextVal: 1 } });
  await prisma.numberSequence.upsert({ where: { id: "ticket" }, update: {}, create: { id: "ticket", prefix: "Q", nextVal: 1 } });

  console.log("Seed complete. Super Admin:", email);
}

async function syncCatalogue(publish = false) {
  return prisma.$transaction(async (tx) => {
    await seedCatalogue(tx);
    if (publish) return publishCatalogue(tx);
  }, { timeout: 60000 });
}

// Publish only catalogue entries. The six CS service rows exist solely to
// carry the quoted cost of each compliance package.
async function publishCatalogue(tx: Prisma.TransactionClient) {
  const serviceRows = await tx.service.findMany({
    where: { slug: { in: services.map((service) => service.slug) } },
    select: { id: true, slug: true, costPaise: true, salePricePaise: true, discountedPricePaise: true },
  });
  const packageSlugs = industries.flatMap(({ slug }) =>
    ["basic", "growth", "ultimate", "ultimate_techno"].map((tier) => `${slug}-${tier}`),
  ).concat(csPackages.map(({ slug }) => slug));
  const packages = await tx.package.findMany({
    where: { slug: { in: packageSlugs } },
    select: {
      id: true, slug: true, tier: true, terms: true, finalPricePaise: true,
      items: { select: { quantity: true, service: { select: { costPaise: true } } } },
    },
  });
  if (serviceRows.length !== services.length || packages.length !== packageSlugs.length) {
    throw new Error("Catalogue incomplete. Publishing cancelled.");
  }

  const sellingPrice = (slug: string, current: number | null, cost: number) => {
    const price = current ?? Math.round(cost * 130 / 100);
    if (price <= 0) throw new Error(`Invalid selling price for ${slug}. Publishing cancelled.`);
    return price;
  };

  for (const service of serviceRows) {
    const salePricePaise = sellingPrice(service.slug, service.salePricePaise, service.costPaise);
    const discount = service.discountedPricePaise;
    if (discount != null && (discount <= 0 || discount > salePricePaise)) {
      throw new Error(`Invalid discount for ${service.slug}. Publishing cancelled.`);
    }
    await tx.service.update({
      where: { id: service.id },
      data: { status: "PUBLISHED", salePricePaise },
    });
  }
  for (const pkg of packages) {
    if (!pkg.items.length) throw new Error(`Empty package: ${pkg.slug}`);
    const cost = pkg.items.reduce((sum, item) => sum + item.quantity * item.service.costPaise, 0);
    await tx.package.update({
      where: { id: pkg.id },
      data: {
        status: "PUBLISHED",
        finalPricePaise: sellingPrice(pkg.slug, pkg.finalPricePaise, cost),
        ...(pkg.tier === "ULTIMATE_TECHNO" && { technoEnabled: true }),
        ...(pkg.terms === "Public selling price is not set until an admin enters a final package price." && {
          terms: "The package covers the work and transaction limits listed in the description.",
        }),
      },
    });
  }
  return { services: serviceRows.length, packages: packages.length };
}

async function seedCatalogue(prisma: Prisma.TransactionClient) {
  const workflowId = async (slug: string) => (await prisma.workflowTemplate.findUniqueOrThrow({ where: { slug } })).id;
  const msmeWorkflowId = await workflowId("msme-udyam");
  const gstWorkflowId = await workflowId("gst-registration");
  const gstReturnWorkflowId = await workflowId("gst-returns");
  const msmeForm = await prisma.dynamicForm.findUniqueOrThrow({ where: { slug: "msme-business-information" } });
  const gstForm = await prisma.dynamicForm.findUniqueOrThrow({ where: { slug: "gst-registration-information" } });
  const gstReturnForm = await prisma.dynamicForm.findUniqueOrThrow({ where: { slug: "gst-return-information" } });
  const categoryRows = await prisma.serviceCategory.findMany();
  const categoryId = new Map(categoryRows.map((row) => [row.slug, row.id]));

  // Package pricing sums service costs. Represent each standalone CS quote
  // with a single draft service so checkout and admin totals agree.
  const complianceServices: SeedService[] = csPackages.map((item) => ({
    slug: item.slug,
    name: item.name,
    category: "compliance-annual-filings",
    shortDescription: item.note,
    cost: item.cost,
    governmentFeeMode: "NOT_ENTERED",
  }));

  const missingFeeNote = "Government fee was not entered in the approved catalogue. This does not mean the fee is zero.";
  for (const service of [...services, ...complianceServices]) {
    const isGstReturn = service.slug.startsWith("cs-gst-");
    const workflowTemplateId = isGstReturn ? gstReturnWorkflowId
      : service.slug === "udyam-msme-registration" ? msmeWorkflowId
      : service.slug === "gst-registration" ? gstWorkflowId : null;
    const isCompliance = service.category === "compliance-annual-filings";
    const existing = await prisma.service.findUnique({ where: { slug: service.slug } });
    if (existing && isCompliance && (existing.categoryId !== categoryId.get(service.category) || existing.name !== service.name)) {
      throw new Error(`Existing service conflicts with CS quote: ${service.slug}`);
    }
    const addFee = existing?.governmentFeeMode === "NOT_ENTERED"
      && existing.governmentFeePaise == null && existing.governmentFeeMinPaise == null
      && existing.governmentFeeMaxPaise == null && service.governmentFee != null
      && (!existing.governmentFeeNote || existing.governmentFeeNote === missingFeeNote);
    const seo = service.slug === "basic-on-page-seo";
    const oldSeo = "Basic page titles and on-page setup for the agreed website pages; not an ongoing SEO campaign.";
    await prisma.service.upsert({
      where: { slug: service.slug },
      update: {
        ...(isCompliance && { costPaise: service.cost * 100 }),
        ...(addFee && { governmentFeeMode: service.governmentFeeMode, governmentFeePaise: service.governmentFee! * 100, governmentFeeNote: service.governmentFeeNote ?? null }),
        ...(seo && existing?.shortDescription === oldSeo && { shortDescription: service.shortDescription }),
        ...(seo && existing?.fullDescription === oldSeo && { fullDescription: service.shortDescription }),
        ...(seo && existing?.included === oldSeo && { included: service.shortDescription }),
      },
      create: {
        categoryId: categoryId.get(service.category)!,
        name: service.name,
        slug: service.slug,
        shortDescription: service.shortDescription,
        fullDescription: service.shortDescription,
        whoNeeds: "Businesses whose activity, constitution and location match this service.",
        included: service.shortDescription,
        requiredDocuments: "PAN, identity proof, address proof and other documents requested for this service.",
        processSteps: "Pay, submit information, upload documents, track progress, receive acknowledgement and final deliverable.",
        preparationTime: "Depends on complete information and authority processing.",
        governmentDisclaimer: "Government processing time and approval are controlled by the relevant authority. AarambhGrow does not guarantee approval or a fixed government timeline.",
        faqsJson: [{ q: "Are government fees included?", a: "No. Government fees are shown separately from the professional sale price." }],
        terms: "Scope is limited to the listed service. Government, testing and third-party charges are extra unless stated.",
        applicability: "Available only when the service matches the customer's actual business activity and location.",
        costPaise: service.cost * 100,
        governmentFeeMode: service.governmentFeeMode,
        governmentFeePaise: service.governmentFee != null ? service.governmentFee * 100 : null,
        governmentFeeMinPaise: service.governmentFeeMin ? service.governmentFeeMin * 100 : null,
        governmentFeeMaxPaise: service.governmentFeeMax ? service.governmentFeeMax * 100 : null,
        governmentFeeNote: service.governmentFeeNote ?? (service.governmentFeeMode === "NOT_ENTERED" ? missingFeeNote : null),
        salePricePaise: service.salePrice ? service.salePrice * 100 : null,
        status: "DRAFT",
        workflowTemplateId,
        formId: isGstReturn ? gstReturnForm.id : service.slug === "udyam-msme-registration" ? msmeForm.id : service.slug === "gst-registration" ? gstForm.id : null,
      },
    });
  }

  const serviceRows = await prisma.service.findMany();
  const serviceBySlug = new Map(serviceRows.map((row) => [row.slug, row]));

  for (const [index, industry] of industries.entries()) {
    const row = await prisma.industry.upsert({
      where: { slug: industry.slug },
      update: { name: industry.name, description: industry.description, sortOrder: index + 1 },
      create: { ...industry, sortOrder: index + 1 },
    });
    const tiers: PackageTierCode[] = ["BASIC", "GROWTH", "ULTIMATE", "ULTIMATE_TECHNO"];
    for (const tier of tiers) {
      const base = tier === "ULTIMATE_TECHNO" ? packageCompositions[industry.slug].ULTIMATE : packageCompositions[industry.slug][tier];
      const slugs = tier === "ULTIMATE_TECHNO" ? [...new Set([...base, ...technoAdds])] : base;
      const pkg = await prisma.package.upsert({
        where: { slug: `${industry.slug}-${tier.toLowerCase()}` },
        update: {},
        create: {
          industryId: row.id,
          kind: "INDUSTRY",
          tier,
          name: `${industry.name} ${tier.replaceAll("_", " ")}`,
          slug: `${industry.slug}-${tier.toLowerCase()}`,
          description: `${industry.description} This starter package includes only catalogue services.`,
          eligibility: "Subject to business activity, location, constitution and document readiness.",
          terms: "Government fees are extra. Approval is not guaranteed.",
          inclusionsNote: slugs.map((slug) => serviceBySlug.get(slug)?.name).filter(Boolean).join("; "),
          status: "DRAFT",
        },
      });
      const links = await prisma.packageService.findMany({ where: { packageId: pkg.id } });
      // Only add the missing ICEGATE line to previously seeded bundles.
      const additions = links.length ? slugs.filter((slug) => slug === "ice-gate-registration") : slugs;
      for (const slug of additions) {
        const service = serviceBySlug.get(slug)!;
        if (links.some((link) => link.serviceId === service.id)) continue;
        await prisma.packageService.create({ data: { packageId: pkg.id, serviceId: service.id } });
        if (links.length && !pkg.inclusionsNote.includes(service.name)) {
          await prisma.package.update({ where: { id: pkg.id }, data: { inclusionsNote: [pkg.inclusionsNote, service.name].filter(Boolean).join("; ") } });
        }
      }
    }
  }

  for (const item of csPackages) {
    const pkg = await prisma.package.upsert({
      where: { slug: item.slug },
      update: { inclusionsNote: item.note, description: item.note },
      create: {
        kind: "CS_COMPLIANCE" as PackageKind,
        tier: "CS",
        name: item.name,
        slug: item.slug,
        description: item.note,
        eligibility: "For the entity type named in the package.",
        terms: "Public selling price is not set until an admin enters a final package price.",
        inclusionsNote: item.note,
        status: "DRAFT",
      },
    });
    const serviceId = serviceBySlug.get(item.slug)!.id;
    const links = await prisma.packageService.findMany({ where: { packageId: pkg.id } });
    if (links.length === 1 && links[0].serviceId === serviceId && links[0].quantity === 1) continue;
    const legacy = item.legacyServices.map((slug) => serviceBySlug.get(slug)?.id);
    if (pkg.kind !== "CS_COMPLIANCE" || (links.length && (
      links.length !== legacy.length || links.some((link) => link.quantity !== 1 || !legacy.includes(link.serviceId))
    ))) {
      throw new Error(`Custom package composition detected for ${item.slug}. Catalogue update cancelled.`);
    }
    await prisma.packageService.deleteMany({ where: { packageId: pkg.id, serviceId: { in: links.map((link) => link.serviceId) } } });
    await prisma.packageService.create({ data: { packageId: pkg.id, serviceId } });
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
