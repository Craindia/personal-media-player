export function videoCategory(body) {
  const { author, series } = body ?? {};
  if (![author, series].every((value) => typeof value === 'string' && value.trim() && value.trim().length <= 80)) return null;
  return { author: author.trim(), series: series.trim() };
}
