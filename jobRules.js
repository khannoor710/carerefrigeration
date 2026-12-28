import { statuses, durations, minute, displayTime } from './dispatch.js';

export class Problem extends Error {
  constructor(message, code = 400) {
    super(message);
    this.code = code;
  }
}
export const nameOf = value => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '');
const optionalDate = value =>
  value === null ||
  (Number.isSafeInteger(value) &&
    value > 0 &&
    value % minute === 0 &&
    value < Date.UTC(2100, 0, 1));
const active = status => !['Completed', 'Cancelled'].includes(status);

export function jobChange(old, data, member, conflict) {
  const {
    version,
    status = old.status,
    notes = old.notes,
    amount = old.amount,
    technicianId = old.technicianId,
    duration = old.duration,
  } = data;
  let {
    visitAt = old.visitAt,
    followUpAt = old.followUpAt,
    followUpNote = old.followUpNote,
  } = data;
  if (!Number.isSafeInteger(version)) throw new Problem('Missing record version.');
  if (version !== old.version)
    throw new Problem('This request changed elsewhere. Refresh before editing.', 409);
  if (
    !statuses.includes(status) ||
    typeof notes !== 'string' ||
    notes.length > 3000 ||
    (amount != null && (!Number.isSafeInteger(amount) || amount < 0 || amount > 10000000))
  )
    throw new Problem('Check status, notes and amount. Enter whole rupees.');
  if (
    !durations.includes(duration) ||
    !optionalDate(visitAt) ||
    !optionalDate(followUpAt) ||
    typeof followUpNote !== 'string' ||
    followUpNote.length > 300
  )
    throw new Problem('Check the dates, duration and follow-up note.');
  const now = Date.now();
  const person = Number.isSafeInteger(technicianId) ? member : null;
  if (
    technicianId !== null &&
    (!person || (!person.active && (active(status) || old.technicianId !== technicianId)))
  )
    throw new Problem('Choose an active technician.');
  if (status === 'Scheduled') {
    if (!person || !visitAt) throw new Problem('Select a technician and a visit date and time.');
    if ((old.status !== status || old.visitAt !== visitAt) && visitAt <= now)
      throw new Problem('Choose a future appointment time.');
    if (conflict)
      throw new Problem(
        'Technician already booked for ' + conflict.ref + '. Change the time or technician.',
        409
      );
  } else if (active(status)) {
    if (visitAt && visitAt !== old.visitAt)
      throw new Problem('Set the status to Scheduled to reserve a visit.');
    visitAt = null;
  } else if (visitAt !== old.visitAt) {
    throw new Problem('Save the visit before closing the enquiry.');
  }
  if (status === 'Cancelled') followUpAt = null;
  if (!followUpAt) followUpNote = '';
  if (followUpAt !== old.followUpAt && followUpAt && followUpAt <= now)
    throw new Problem('Choose a future follow-up time.');
  const completedAt =
    status === 'Completed' ? (old.status === 'Completed' ? old.completedAt : now) : null;
  const changes = [];
  if (status !== old.status) changes.push(old.status + ' → ' + status);
  if (technicianId !== old.technicianId)
    changes.push(person ? 'Assigned to ' + person.name : 'Technician unassigned');
  if (visitAt !== old.visitAt || (visitAt && duration !== old.duration))
    changes.push(
      visitAt ? 'Visit · ' + displayTime(visitAt) + ' · ' + duration + ' min' : 'Visit cleared'
    );
  if (old.followUpAt !== followUpAt || old.followUpNote !== followUpNote)
    changes.push(
      followUpAt
        ? 'Follow-up · ' + displayTime(followUpAt) + (followUpNote ? ' · ' + followUpNote : '')
        : (status === 'Cancelled' ? 'Follow-up cancelled' : 'Follow-up closed') +
            (old.followUpNote ? ' · ' + old.followUpNote : '')
    );
  if (notes !== old.notes) changes.push(notes ? 'Notes · ' + notes : 'Notes cleared');
  if (amount !== old.amount)
    changes.push(amount === null ? 'Amount cleared' : 'Collected ₹' + amount);
  if (old.duration !== duration && !visitAt) changes.push('Duration · ' + duration + ' min');

  return {
    status,
    notes,
    amount,
    technicianId,
    duration,
    visitAt,
    followUpAt,
    followUpNote,
    completedAt,
    changes,
    version,
  };
}
