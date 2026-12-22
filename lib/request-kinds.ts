export const REQUEST_KINDS = ["Vehicle wrap", "Yard or job sign", "Local ad", "Design", "Print order", "Something else"] as const;
export const REQUEST_STATUSES = ["New", "In progress", "Waiting on you", "Done", "Declined"] as const;
export const isClosed = (status: string) => status === "Done" || status === "Declined";
