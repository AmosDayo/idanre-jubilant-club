export function displayClubPosition(value?: string | null) {
  if (value == null || !value.trim()) return "Not assigned";
  return ["Member", "Members", "Members*"].includes(value) ? "Ordinary Member" : value;
}
