// Reads the error message from a failed API response. Returns the server's message when there is one,
// otherwise the fallback (which should say what could not be done).
export async function readError(res, fallback) {
  try {
    const d = await res.json();
    const m = typeof d?.error === 'string' ? d.error.trim() : '';
    return m || fallback;
  } catch { return fallback; }
}
