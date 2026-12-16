export function displayClubPosition(value?: string | null) {
  if (value == null || !value.trim()) return "Not assigned";
  return /^(ordinary member|members?\*?)$/i.test(value.trim()) ? "Member" : value;
}
