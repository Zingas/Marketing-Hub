import type { Fields, TableKey } from "./tables";

// Sample private records for demo mode. Every name, price and minimum here is made up.

const vero = "Vero Beach, FL";
const nash = "Nashville, TN";
const omaha = "Omaha, NE";

const week = (location: string, week: string, leads: number, appointments: number, sales: number, revenue: number, spend: number) => ({
  id: `${location.slice(0, 4).trim().toLowerCase()}-${week}`,
  location,
  week,
  leads: String(leads),
  appointments: String(appointments),
  sales: String(sales),
  revenue: String(revenue),
  spend: String(spend),
});

export const DEMO_RECORDS: { [K in TableKey]?: Partial<Fields<K>>[] } = {
  rules: [
    { id: "launch", name: "Launch window", from: "0", to: "3", basis: "period", digital: "14000", local: "10800", total: "24800", percent: "" },
    { id: "steady", name: "Months 4 to 12", from: "4", to: "12", basis: "month", total: "4000", percent: "8" },
    { id: "year2", name: "Months 13 to 24", from: "13", to: "24", basis: "month", total: "3000", percent: "5" },
  ],
  options: [
    { id: "territory.second", value: "40" },
    { id: "territory.more", value: "20" },
  ],
  fund: [
    { id: "f1", location: vero, name: "Riverside Theatre season program", kind: "Sponsorship", cost: "3200", billing: "One time", start: "2027-03-01", chosen: "yes", contact: "Dana Whitlock, 555-0142", note: "Full page in every program, plus two banners.", addedBy: "Taylor Quinn", signedOn: "2026-12-11", agreement: "https://example.com/agreement" },
    { id: "f2", location: vero, name: "Island living magazine, half page", kind: "Magazine or print ad", cost: "950", billing: "Every month", months: "6", start: "2027-02-01", chosen: "yes", note: "They want artwork by the 10th of the month before.", addedBy: "Taylor Quinn" },
    { id: "f3", location: vero, name: "Little League outfield sign", kind: "Sponsorship", cost: "600", billing: "One time", start: "2027-03-15", chosen: "yes", contact: "league@example.com", addedBy: "Casey Morgan" },
    { id: "f4", location: vero, name: "Spring home show booth", kind: "Home show or event", cost: "2800", billing: "One time", start: "2027-04-09", chosen: "yes", note: "10 by 10 corner booth.", hqNote: "Good fit. Ask for the aisle by the entrance.", addedBy: "Taylor Quinn" },
    { id: "f5", location: vero, name: "Golf club scorecard ad", kind: "Sponsorship", cost: "4500", billing: "One time", start: "2027-03-01", chosen: "", note: "Two-year deal. Seems high.", addedBy: "Taylor Quinn" },
    { id: "f6", location: vero, name: "Chamber of commerce", kind: "Membership or networking", cost: "425", billing: "One time", start: "2027-02-10", chosen: "", addedBy: "Taylor Quinn" },
    { id: "f7", location: nash, name: "Neighborhood mailer", kind: "Direct mail", cost: "1400", billing: "Every month", months: "3", start: "2026-12-01", chosen: "yes", addedBy: "Sam Carter" },
  ],
  spend: [
    { id: "s1", location: vero, month: "2027-02", paidPlanned: "4200" },
    { id: "s2", location: vero, month: "2027-03", paidPlanned: "5800" },
    { id: "s3", location: vero, month: "2027-04", paidPlanned: "5600" },
    { id: "s4", location: vero, month: "2027-05", paidPlanned: "4000" },
    { id: "s5", location: vero, month: "2027-06", paidPlanned: "4800" },
    { id: "s6", location: nash, month: "2026-10", paidPlanned: "2800", meta: "1700", google: "960", simplifi: "250", agencyFees: "900", localOther: "750", revenue: "41000" },
    { id: "s7", location: nash, month: "2026-11", paidPlanned: "2800", meta: "1605", google: "890", simplifi: "250", agencyFees: "900", localOther: "0", revenue: "58500" },
    { id: "s8", location: nash, month: "2026-12", paidPlanned: "2600", meta: "1130", google: "850", simplifi: "0", agencyFees: "900", localOther: "500" },
    { id: "s9", location: omaha, month: "2026-11", paidPlanned: "5200", paidActual: "5105", localActual: "2300", revenue: "22400" },
  ],
  goals: [
    { id: nash, leads: "14", appointments: "6", sales: "2", costPerAppointment: "160" },
    { id: omaha, leads: "18", appointments: "7", sales: "2", costPerAppointment: "220" },
  ],
  weeks: [
    week(nash, "2026-11-02", 11, 5, 1, 9800, 905),
    week(nash, "2026-11-09", 15, 6, 2, 17400, 880),
    week(nash, "2026-11-16", 13, 7, 2, 21100, 930),
    week(nash, "2026-11-23", 8, 3, 1, 6200, 610),
    week(nash, "2026-11-30", 16, 6, 2, 15900, 890),
    week(nash, "2026-12-07", 18, 8, 3, 28300, 915),
    week(nash, "2026-12-14", 14, 6, 1, 11200, 870),
    week(omaha, "2026-11-23", 12, 4, 1, 7900, 1240),
    week(omaha, "2026-11-30", 17, 6, 1, 8400, 1310),
    week(omaha, "2026-12-07", 20, 8, 2, 16800, 1290),
    week(omaha, "2026-12-14", 19, 7, 2, 14300, 1275),
  ],
  ledger: [
    { id: "l1", date: "2026-10-05", kind: "In", location: nash, amount: "1200", what: "Third quarter contribution" },
    { id: "l2", date: "2026-10-05", kind: "In", location: omaha, amount: "900", what: "Third quarter contribution" },
    { id: "l3", date: "2026-11-03", kind: "In", location: vero, amount: "500", what: "Opening contribution" },
    { id: "l4", date: "2026-11-12", kind: "Out", amount: "850", what: "Fall photo shoot", note: "Two installs in Vero Beach. The photos are in the library." },
    { id: "l5", date: "2026-12-01", kind: "Out", amount: "320", what: "Yard sign artwork refresh" },
  ],
  videos: [
    { id: "nashville-tn.2026-12.cool-evenings-still-outside", location: nash, month: "2026-12", script: "cool-evenings-still-outside", title: "Cool evenings, still outside", stage: "Approved", due: "2026-12-29" },
    { id: "omaha-ne.2026-12.why-we-measure-twice", location: omaha, month: "2026-12", script: "why-we-measure-twice", title: "Why we measure twice", stage: "Editing", owner: "Morgan Ellis", due: "2026-12-24" },
    {
      id: "vero-beach-fl.2026-11.ready-before-the-guests-arrive",
      location: vero,
      month: "2026-11",
      script: "ready-before-the-guests-arrive",
      title: "Ready before the guests arrive",
      stage: "Ready",
      owner: "Morgan Ellis",
      due: "2026-12-18",
      caption: "Dinner outside, without the glare or the bugs. The louvers angle for shade in the afternoon, and the screens come down when the light drops. Book a free consultation at the link in our bio.",
      file: "demo-cut-vero",
      fileName: "Ready before the guests arrive - final.mp4",
      readyOn: "2026-12-17",
    },
    {
      id: "nashville-tn.2026-11.afternoon-glare-fixed",
      location: nash,
      month: "2026-11",
      script: "afternoon-glare-fixed",
      title: "Afternoon glare, fixed",
      stage: "Posted",
      owner: "Morgan Ellis",
      caption: "Same view, without the glare.",
      file: "demo-cut-nashville",
      fileName: "Afternoon glare - final.mp4",
      readyOn: "2026-12-02",
      postedOn: "2026-12-04",
      postedBy: "Sam Carter",
    },
  ],
  requests: [
    { id: "r1", location: vero, kind: "Yard or job sign", title: "Yard signs with our phone number", details: "About 25 signs, 18 by 24, for our first installs.", neededBy: "2027-02-15", status: "In progress", owner: "Riley Brooks", reply: "Proof coming this week.", createdOn: "2026-12-15", createdBy: "Taylor Quinn", updatedOn: "2026-12-18" },
    { id: "r2", location: nash, kind: "Local ad", title: "Half-page ad for the spring home show guide", details: "7.5 by 4.75 inches, PDF, no bleed.", neededBy: "2027-01-20", status: "New", createdOn: "2026-12-21", createdBy: "Sam Carter", updatedOn: "2026-12-21" },
    { id: "r3", location: omaha, kind: "Vehicle wrap", title: "Wrap for the second van", neededBy: "2027-01-30", status: "Done", owner: "Alex Rivera", reply: "Sent to the wrap shop on the 14th.", createdOn: "2026-12-01", createdBy: "Jordan Lee", updatedOn: "2026-12-14" },
    { id: "r4", location: vero, kind: "Question", title: "Can our ads target part of a ZIP code?", details: "Half of 32963 is too far for us to drive.", status: "In progress", owner: "Riley Brooks", createdOn: "2026-12-17", askedAt: "2026-12-17T15:10:00.000Z", createdBy: "Taylor Quinn", askedBy: "owner.verobeach@example.com", waitingSince: "2026-12-18T19:30:00.000Z", updatedOn: "2026-12-18" },
  ],
  requestNotes: [
    { id: "m1", request: "r4", at: "2026-12-17T18:05:00.000Z", by: "Riley Brooks", side: "HQ", text: "Which side of the bridge do you want to keep?" },
    { id: "m2", request: "r4", at: "2026-12-18T19:30:00.000Z", by: "Taylor Quinn", side: "Location", text: "The beach side, please." },
  ],
  events: [
    { id: "e1", date: "2027-01-11", title: "Paid ads start", kind: "Campaign", note: "Vero Beach goes first." , locations: vero },
    { id: "e2", date: "2027-01-05", title: "Film January scripts", kind: "Filming" },
    { id: "e3", date: "2027-01-22", end: "2027-01-24", title: "Nashville home and remodeling expo", kind: "Home show", locations: nash },
    { id: "e4", date: "2026-12-30", title: "Spring catalog goes to the printer", kind: "Print deadline" },
  ],
  partners: [
    { id: "p1", location: vero, name: "Jamie Ortiz", company: "Ortiz Custom Homes", kind: "Builder", phone: "555-0117", status: "Talking", nextStep: "Drop off the louver sample", nextDate: "2026-12-29" },
    { id: "p2", location: vero, name: "Robin Hale", company: "Hale Interiors", kind: "Designer", email: "robin@example.com", status: "Sending referrals", nextStep: "Send the shade fabric book", nextDate: "2027-01-08" },
    { id: "p3", location: vero, name: "Chris Doyle", company: "Doyle Landscaping", kind: "Landscaper", status: "Not contacted" },
    { id: "p4", location: nash, name: "Pat Lindgren", company: "Lindgren Build", kind: "Builder", phone: "555-0188", status: "Sending referrals", nextDate: "2026-12-18", nextStep: "Lunch" },
  ],
  partnerNotes: [
    { id: "n1", partner: "p1", date: "2026-12-12", by: "Taylor Quinn", note: "Met at the job site on A1A. Three patios under way, wants to see a louver up close." },
    { id: "n2", partner: "p2", date: "2026-12-09", by: "Casey Morgan", note: "Sent two window clients our way." },
  ],
  winners: [
    { id: "w1", kind: "Video", title: "Afternoon glare, fixed", location: nash, why: "The before and after is clear in the first two seconds.", how: "Film the same window at four o'clock, before and after.", video: "nashville-tn.2026-11.afternoon-glare-fixed", addedOn: "2026-12-10" },
    { id: "w2", kind: "Offer", title: "Free fabric samples at the consultation", location: omaha, why: "People booked sooner when they had something to look forward to.", how: "Mention it in the last line of the ad and on the thank-you page.", addedOn: "2026-12-12" },
  ],
  vendors: [
    { id: "v1", name: "Coastal Wrap Shop", what: "Vehicle wraps", contact: "Lee Navarro", phone: "555-0163", price: "Ask for the franchise rate.", send: "The signed-off wrap file, the van's year and model, and four photos.", locations: vero },
    { id: "v2", name: "Midwest Sign Co.", what: "Yard and job signs", email: "orders@example.com", price: "Cheaper from 25 signs up.", send: "The yard sign PDF and a delivery address." },
  ],
  files: [
    { id: "demo-file-17", products: "Louvered pergolas", setting: "Backyard or patio", tags: "dusk" },
    { id: "demo-file-18", products: "Louvered pergolas", setting: "Pool" },
  ],
  access: [{ id: "a1", email: "newowner@example.com", name: "Jesse Tran", on: "2026-12-21", status: "New" }],
  outbox: [
    {
      id: "o1",
      key: "reshoot/demo",
      kind: "reshoot",
      location: nash,
      to: "owner.nashville@example.com",
      subject: "Can you film one clip again?",
      body: "Hi Sam,\n\nHQ watched IMG_2041.mov for \"Our favorite install this year\" and asked for another take.\n\nTheir note: Hold the phone upright and move closer to the window.\n\nFilm it again when you can, then upload it in the same place:\nhttps://hub.example.com/videos?month=2026-12",
      status: "Waiting",
      createdOn: "2026-12-21",
    },
  ],
};
