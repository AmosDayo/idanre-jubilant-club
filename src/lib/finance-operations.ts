export function financeOperationsAccess(isAdministrator: boolean, role: string) {
  const postsLedger = isAdministrator || role === "Financial Secretary";
  const reviewsPayments = postsLedger || role === "Treasurer" || role === "Auditor";
  return {
    postsLedger,
    reviewsPayments,
    seesExpenseApprovals: reviewsPayments || role === "President",
  };
}
