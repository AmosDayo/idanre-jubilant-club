const clubEventDateTime = new Intl.DateTimeFormat("en-NG", {
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Africa/Lagos",
  timeZoneName: "short"
});

export function formatClubEventDateTime(value: string): string {
  return clubEventDateTime.format(new Date(value));
}
