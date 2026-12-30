function list(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((v) => v.trim().toLowerCase())
    .filter(Boolean);
}

export const config = {
  rootFolderId: process.env.HUB_DRIVE_FOLDER_ID ?? "",
  settingsSheetId: process.env.HUB_SETTINGS_SHEET_ID ?? "",
  serviceAccountKey: process.env.GOOGLE_SERVICE_ACCOUNT_KEY ?? "",
  allowedDomains: list(process.env.HUB_ALLOWED_DOMAINS),
  adminEmails: list(process.env.HUB_ADMIN_EMAILS),
  authConfigured: Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET && process.env.AUTH_SECRET),
  /** How long Drive and Sheet data is cached before the hub re-reads it. */
  cacheSeconds: Number(process.env.HUB_CACHE_SECONDS ?? 300),
  /** Shown in the footer as the place to send questions. */
  supportEmail: process.env.HUB_SUPPORT_EMAIL ?? "",
  /**
   * Where franchisee video uploads go: a Shared Drive (or a folder inside one) where the
   * service account is a Manager. It has to be a Shared Drive because service accounts
   * have no storage of their own and can't own files in someone's My Drive.
   */
  uploadsFolderId: process.env.HUB_UPLOADS_FOLDER_ID ?? "",
  /**
   * Optional: where each location's private documents go. By default they go in a
   * "_Location documents" folder inside the uploads Shared Drive.
   */
  locationDocsFolderId: process.env.HUB_LOCATION_DOCS_FOLDER_ID ?? "",
  /** Share each location's upload folder with that location's people, so it shows up in their Google Drive. */
  shareUploadFolders: process.env.HUB_SHARE_UPLOAD_FOLDERS !== "0",
  /** Vercel sends this with scheduled (cron) requests. */
  cronSecret: process.env.CRON_SECRET ?? "",
  /**
   * Optional: the private Google Sheet for budgets, partners, requests and emails. By default the
   * hub makes one called "_Hub Records" in the uploads Shared Drive, which only HQ can open.
   */
  recordsSheetId: process.env.HUB_RECORDS_SHEET_ID ?? "",
  /**
   * Optional: the Postgres database the records move to (lib/move.ts). Vercel sets this when a
   * database is connected to the project.
   */
  databaseUrl: process.env.DATABASE_URL ?? "",
  /** Sending email, through SendGrid. Without these, emails wait in the hub and nothing goes out. */
  emailKey: process.env.SENDGRID_API_KEY ?? "",
  emailFrom: process.env.HUB_EMAIL_FROM ?? "",
  emailReplyTo: process.env.HUB_EMAIL_REPLY_TO ?? "",
  /** Questions from outside the hub. Without its secret, each door stays shut. */
  inboundSecret: process.env.HUB_INBOUND_SECRET ?? "",
  cozeeSecret: process.env.HUB_COZEE_SECRET ?? "",
  /** Email domains only locations use, so a question from one is kept even if the person isn't in the hub yet. */
  locationDomains: list(process.env.HUB_LOCATION_DOMAINS ?? "zingas.com"),
  /** Ask the hub and the library suggestions. Both settings are needed. */
  aiKey: process.env.ANTHROPIC_API_KEY ?? "",
  aiModel: process.env.HUB_AI_MODEL ?? "",
  /** The hub's own address, for links in emails. Vercel fills in the second one. */
  hubUrl: (process.env.HUB_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "")).replace(/\/+$/, ""),
};

/**
 * Demo mode runs the hub on sample data with no Google credentials, for local previews.
 * It turns on only when explicitly requested or when nothing Google-related is configured,
 * so a half-configured production deploy fails loudly instead of quietly serving demo data.
 */
export const isDemo =
  process.env.HUB_DEMO === "1" || (!config.rootFolderId && !config.serviceAccountKey && !config.authConfigured);

export function driveFolderUrl(id: string) {
  return `https://drive.google.com/drive/folders/${id}`;
}
