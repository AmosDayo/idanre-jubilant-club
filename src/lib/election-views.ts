export type ElectionView = "voting" | "nominations" | "results";

export function electionView(value: string | null | undefined): ElectionView {
  switch (value?.toLowerCase()) {
    case "nominations": return "nominations";
    case "history":
    case "published":
    case "results": return "results";
    default: return "voting";
  }
}

export function electionIsInView(phase: string, view: ElectionView, admin: boolean): boolean {
  if (view === "voting") return phase === "Voting";
  if (view === "nominations") return phase === "Nominations" || (admin && phase === "Insufficient candidates");
  return ["Closed", "Published", "Cancelled", "Insufficient candidates"].includes(phase);
}
