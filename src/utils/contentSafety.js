export async function checkContentSafety(text) {
  return {safe:!/(?:01[016789][ .-]?\d{3,4}[ .-]?\d{4}|[\w.+-]+@[\w.-]+)/i.test(text)};
}
