/** Matching what a passenger types against train names and numbers. */

/**
 * Every typed word must appear in the number, the name, or where the train
 * starts and ends (people often call a train by its starting town).
 */
export function matchTrains<T extends { no: string; name: string; ends?: string }>(trains: T[], query: string) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return trains;
  return trains.filter((train) => {
    const text = `${train.no} ${train.name} ${train.ends ?? ""}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}
