export function addHours(from: Date, hours: number): Date {
  return new Date(from.getTime() + hours * 60 * 60 * 1000);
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
      next.setUTCMonth(next.getUTCMonth() + count);
      break;
    case "year":
      next.setUTCFullYear(next.getUTCFullYear() + count);
      break;
    default:
      throw new Error(`Unknown billing interval: ${interval}`);
  }
  return next;
}
