/**
 * Restrict office dropdown choices to active roster members who do not hold a
 * different office or the Financial Secretary appointment. Keep the current
 * holder visible even when their profile is no longer in the active roster so
 * the administrator can identify and explicitly clear an outdated assignment.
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
  const candidates = people.filter(
    (person) =>
      person.id === officers[office] ||
      (person.id !== financialSecretaryId &&
        !Object.entries(officers).some(
          ([assignedOffice, id]) =>
            assignedOffice !== office && id === person.id,
        )),
  );

  const currentId = officers[office];
  const currentProfile = appointedProfiles.find(
    (profile) => profile.id === currentId,
  );
  if (currentProfile && !candidates.some((person) => person.id === currentId)) {
    const active = ["Active", "Dues Paid"].includes(
      currentProfile.membership_status,
    );
    candidates.push({
      id: currentProfile.id,
      name:
        currentProfile.full_name +
        (active && currentProfile.role === "member"
          ? ""
          : " · No longer eligible"),
    });
  }
  return candidates;
}
