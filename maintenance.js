// Calendar dates belong to Mumbai. Contract end is inclusive.
export const day = 86400000;
export const plans = { Basic: 2, Standard: 3, Premium: 4 };
export const todayIST = (now = Date.now()) =>
  new Date(now + 330 * 60000).toISOString().slice(0, 10);
export const afterDays = (date, days) =>
  new Date(Date.parse(date) + days * day).toISOString().slice(0, 10);
export const localDay = date => Date.parse(date + 'T10:00:00+05:30');
export const prettyDate = date =>
  new Date(date + 'T12:00:00+05:30').toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
export function annualEnd(start) {
  const then = new Date(start);
  then.setUTCFullYear(then.getUTCFullYear() + 1);
  return new Date(then.getTime() - day).toISOString().slice(0, 10);
}
export function planState(plan, today = todayIST()) {
  if (plan.cancelled) return 'Cancelled';
  if (plan.renewedBy) return 'Renewed';
  if (plan.ends < today) return 'Expired';
  if (plan.starts > today) return 'Upcoming';
  if (plan.ends <= afterDays(today, 30)) return 'Renew soon';
  return 'Active';
}
export function suggestedVisit(starts, ends, total, done) {
  if (done >= total) return '';
  return afterDays(
    starts,
    Math.floor((((Date.parse(ends) - Date.parse(starts)) / day) * (done + 1)) / (total + 1))
  );
}
