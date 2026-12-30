export function addHours(from: Date, hours: number): Date {
  return new Date(from.getTime() + hours * 60 * 60 * 1000);
}

// setUTCMonth rolls over when the target month is shorter (Jan 31 + 1 month =
// Mar 3), so go back to the last day of the month that was meant.
function addMonths(from: Date, months: number): Date {
  const next = new Date(from);
  next.setUTCMonth(next.getUTCMonth() + months);
  if (next.getUTCDate() !== from.getUTCDate()) {
    next.setUTCDate(0);
  }
  return next;
}

export function addInterval(from: Date, interval: string, count: number): Date {
  const next = new Date(from);
  switch (interval) {
    case "day":
      next.setUTCDate(next.getUTCDate() + count);
      break;
    case "week":
      next.setUTCDate(next.getUTCDate() + count * 7);
      break;
    case "month":
      return addMonths(from, count);
    case "year":
      return addMonths(from, count * 12);
    default:
      throw new Error(`Unknown billing interval: ${interval}`);
  }
  return next;
}
