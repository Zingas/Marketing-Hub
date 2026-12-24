/** A problem worth showing to the person as written. */
export class SheetWriteError extends Error {}

/** Someone else's save got there first: the row changed or went away, or the same thing was just added. */
export class StaleRow extends SheetWriteError {
  constructor(message = "Someone changed or removed this since you opened it. Reload the page to see the latest version.") {
    super(message);
  }
}
