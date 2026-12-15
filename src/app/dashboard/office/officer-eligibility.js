/**
 * Return every member in the active roster for every office. If the current
 * office holder is no longer active, keep them visible so an administrator can
 * explicitly clear that stale appointment.
 *
 * @param {{ id: string, name: string, status?: string }[]} people Active member roster from finance_read().
 * @param {Record<string, string>} officers Current elected-office assignments.
 * @param {string | null} financialSecretaryId Current Financial Secretary account ID.
 * @param {string} office Office whose dropdown is being built.
 * @param {{ id: string, full_name: string, role: string, membership_status: string }[]} appointedProfiles Current office-holder profiles loaded for administrators.
 */
export function eligibleOfficerCandidates(
  people,
  officers,
  financialSecretaryId,
  office,
  appointedProfiles = [],
) {
  const candidates = [...people];
  const currentId = office === "Financial Secretary"
    ? financialSecretaryId
    : officers[office];
  const currentProfile = appointedProfiles.find(
    (profile) => profile.id === currentId,
  );
  if (currentProfile && !candidates.some((person) => person.id === currentId)) {
    candidates.push({
      id: currentProfile.id,
      name: currentProfile.full_name + " · No longer eligible",
    });
  }
  return candidates;
}
