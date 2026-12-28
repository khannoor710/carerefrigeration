// Absolute timestamps are stored in milliseconds. Only the admin UI translates them to IST.
export const statuses = ['New', 'Contacted', 'Scheduled', 'Completed', 'Cancelled'];
export const durations = [30, 45, 60, 90, 120, 150, 180, 240];
export const minute = 60000;
export const istInput = ms => new Date(ms + 330 * minute).toISOString().slice(0, 16);
export const fromIst = value => (value ? Date.parse(value + ':00+05:30') : null);
export const displayTime = ms =>
  new Date(ms).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
