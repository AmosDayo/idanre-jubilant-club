export async function loadAllDirectoryMembers(fetchPage, pageSize = 500) {
  const members = [];
  let offset = 0;
  let count = null;

  do {
    const result = await fetchPage(offset, offset + pageSize - 1);
    if (result.error) return { data: null, error: result.error };
    if (result.count == null) {
      return {
        data: null,
        error: new Error("The member directory total could not be determined."),
      };
    }

    const page = result.data || [];
    if (page.length === 0 && offset < result.count) {
      return {
        data: null,
        error: new Error("The member directory stopped loading before completion."),
      };
    }

    members.push(...page);
    offset += page.length;
    count = result.count;
  } while (offset < count);

  return { data: members, error: null };
}
