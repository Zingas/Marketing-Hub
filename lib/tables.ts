import type { Tab } from "./tabs";

// Records that belong to one location or that only HQ should see: budgets, partners, requests,
// emails and so on. Until they move to the database (lib/records-home.ts) they live in their own
// private sheet, away from the settings sheet, because that one sits in the Drive folder the
// library is read from (see lib/records-sheet.ts).
// Every cell is text. Column A is always the record's id.

type Columns = { id: string } & Record<string, string>;

export interface Table<C extends Columns = Columns> extends Tab {
  fields: readonly (keyof C & string)[];
  private: true;
}

const table = <const C extends Columns>(title: string, columns: C): Table<C> => ({
  title,
  headers: Object.values(columns),
  fields: Object.keys(columns) as (keyof C & string)[],
  private: true,
});

export const TABLES = {
  /** One video per script and location, from approval to posting. */
  videos: table("Videos", {
    id: "ID",
    location: "Location",
    month: "Month",
    script: "Script",
    title: "Title",
    stage: "Stage",
    owner: "Owner",
    due: "Due",
    caption: "Caption",
    file: "Finished file",
    fileName: "Finished file name",
    readyOn: "Ready on",
    postedOn: "Posted on",
    postedBy: "Posted by",
    postLink: "Post link",
    note: "Note",
  }),
  requests: table("Requests", {
    id: "ID",
    location: "Location",
    kind: "Kind",
    title: "Title",
    details: "Details",
    neededBy: "Needed by",
    status: "Status",
    owner: "Owner",
    reply: "Reply",
    link: "Link",
    createdOn: "Created on",
    createdBy: "Created by",
    updatedOn: "Updated on",
    askedAt: "Asked at",
    askedBy: "Asked by email",
    waitingSince: "Waiting since",
    /** Changes with every message, so an answer written before the newest one is refused. */
    lastMessage: "Last message at",
    /** The go-to-market option it's for, when it was asked for there. */
    fund: "Fund option",
    cozee: "Cozee task",
  }),
  /** The conversation on a request, oldest first. `side` is "HQ" or "Location". */
  requestNotes: table("Request messages", { id: "ID", request: "Request", at: "At", by: "By", side: "Side", text: "Message" }),
  events: table("Calendar", { id: "ID", date: "Date", end: "End", title: "Title", kind: "Kind", locations: "Locations", note: "Note" }),
  partners: table("Partners", {
    id: "ID",
    location: "Location",
    name: "Name",
    company: "Company",
    kind: "Kind",
    phone: "Phone",
    email: "Email",
    status: "Status",
    nextStep: "Next step",
    nextDate: "Next date",
  }),
  partnerNotes: table("Partner notes", { id: "ID", partner: "Partner", date: "Date", by: "By", note: "Note" }),
  /** The go-to-market fund: what a location has looked at, what it costs and what it chose. */
  fund: table("Go-to-market fund", {
    id: "ID",
    location: "Location",
    name: "Name",
    kind: "Kind",
    cost: "Cost",
    billing: "Billing",
    months: "Months",
    start: "Start",
    chosen: "Chosen",
    contact: "Contact",
    note: "Note",
    counts: "Counts toward the minimum",
    hqNote: "HQ note",
    addedBy: "Added by",
    signedOn: "Agreement signed on",
    agreement: "Agreement link",
  }),
  spend: table("Spend", {
    id: "ID",
    location: "Location",
    month: "Month",
    paidPlanned: "Paid media planned",
    paidActual: "Paid media actual",
    localActual: "Local marketing actual",
    revenue: "Net revenue",
    note: "Note",
    meta: "Meta spend",
    google: "Google spend",
    simplifi: "Simpli.fi spend",
    agencyFees: "Agency fees",
    localOther: "Other local spend",
  }),
  rules: table("Franchise minimums", {
    id: "ID",
    name: "Name",
    from: "From month",
    to: "To month",
    basis: "Basis",
    digital: "Digital minimum",
    local: "Local minimum",
    total: "Total minimum",
    percent: "Percent of net revenue",
  }),
  weeks: table("Scorecard", { id: "ID", location: "Location", week: "Week of", leads: "Leads", appointments: "Appointments", sales: "Sales", revenue: "Sales amount", spend: "Spend" }),
  goals: table("Goals", { id: "ID", leads: "Leads a week", appointments: "Appointments a week", sales: "Sales a week", costPerAppointment: "Cost per appointment" }),
  ledger: table("Marketing fund", { id: "ID", date: "Date", kind: "Kind", location: "Location", amount: "Amount", what: "What", note: "Note" }),
  winners: table("What works", { id: "ID", kind: "Kind", title: "Title", location: "Location", why: "Why it worked", how: "How to use it", link: "Link", video: "Video", addedOn: "Added on" }),
  vendors: table("Vendors", { id: "ID", name: "Name", what: "What for", contact: "Contact", phone: "Phone", email: "Email", website: "Website", price: "Price notes", send: "What to send", locations: "Locations" }),
  /** Names, tags and end dates for library files. The id is the Drive file's id. */
  files: table("Library files", {
    id: "File ID",
    name: "Name",
    products: "Products",
    setting: "Setting",
    tags: "Tags",
    ends: "End date",
    suggestedName: "Suggested name",
    suggestedProducts: "Suggested products",
    suggestedSetting: "Suggested setting",
    suggestion: "Suggestion",
  }),
  wraps: table("Vehicle wrap", { id: "ID", file: "File ID", name: "Name", approvedOn: "Approved on", approvedBy: "Approved by", note: "Note", status: "Status" }),
  saved: table("Saved files", { id: "ID", email: "Email", file: "File ID" }),
  reads: table("Announcement reads", { id: "ID", announcement: "Announcement", email: "Email", location: "Location", on: "On" }),
  access: table("Access requests", { id: "ID", email: "Email", name: "Name", note: "Note", on: "On", status: "Status" }),
  outbox: table("Email outbox", { id: "ID", key: "Key", kind: "Kind", location: "Location", to: "To", subject: "Subject", body: "Body", status: "Status", createdOn: "Created on", sentOn: "Sent on", problem: "Problem" }),
  /** One-off settings, by name. */
  options: table("Options", { id: "Name", value: "Value" }),
} as const;

export type TableKey = keyof typeof TABLES;
export type FieldOf<K extends TableKey> = (typeof TABLES)[K]["fields"][number];
export type Fields<K extends TableKey> = Record<FieldOf<K>, string>;
/** A saved record. `ref` changes whenever anything in it does (see rowRef). */
export type Rec<K extends TableKey> = Fields<K> & { ref: string };
export type Records = { [K in TableKey]: Rec<K>[] };

export const TABLE_KEYS = Object.keys(TABLES) as TableKey[];
