// Reads every row of a Supabase query. A single request returns at most 1,000 rows
// (the API's default cap), so this reads in pages until a short page comes back.
// buildQuery must return a NEW query each call, ordered by a stable column, e.g.
//   fetchAllRows(() => supabase.from("variants").select("id").eq("tenant_id", t).order("id"))
const PAGE = 1000;

export default async function fetchAllRows(buildQuery) {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await buildQuery().range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) break;
  }
  return rows;
}
