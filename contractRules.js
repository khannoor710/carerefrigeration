import { plans, todayIST, afterDays } from './maintenance.js';
function validDate(value) {
  return (
    typeof value === 'string' &&
    /^20\d\d-\d\d-\d\d$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    afterDays(value, 0) === value
  );
}
export function check(ok, message, status = 400) {
  if (!ok) throw Object.assign(Error(message), { status });
}

export function coverageLabel(data, previous) {
  const { plan, appliance, starts, ends, fee, visits, nextVisit } = data;
  check(
    typeof plan === 'string' &&
      Object.hasOwn(plans, plan) &&
      typeof appliance === 'string' &&
      appliance.trim().length &&
      appliance.length <= 90,
    'Choose the plan and covered appliance.'
  );
  check(
    Number.isInteger(fee) &&
      fee >= 0 &&
      fee <= 10000000 &&
      Number.isInteger(visits) &&
      visits >= 1 &&
      visits <= 24,
    'Check the price and visit allowance.'
  );
  check(
    validDate(starts) &&
      validDate(ends) &&
      ends > starts &&
      ends >= todayIST() &&
      ends <= afterDays(starts, 731),
    'Choose a valid coverage period ending today or later.'
  );
  check(
    validDate(nextVisit) && nextVisit >= starts && nextVisit <= ends,
    'Set a service date within the coverage period.'
  );
  if (previous) check(starts > previous.ends, 'Renewal must begin after existing coverage.');
  const label = appliance.trim().replace(/\s+/g, ' ');

  return label;
}
export function serviceChange(contract, data, last) {
  const { used, visits, starts, ends } = contract;
  const { action } = data;
  let detail;
  check(used < visits, 'All included visits are logged.');
  const service = action === 'visit';
  check(service || action === 'reschedule', 'Unsupported plan action.');
  const done = used + Number(service);
  const nextVisit = done >= visits ? '' : data.nextVisit;
  if (service) {
    check(
      validDate(data.serviced) &&
        data.serviced >= starts &&
        data.serviced <= (todayIST() < ends ? todayIST() : ends) &&
        (!last || data.serviced >= last),
      'Check the completed service date.'
    );
    check(
      typeof data.notes === 'string' && data.notes.trim() && data.notes.length <= 500,
      'Describe the completed service.'
    );
    detail = 'AMC visit ' + done + '/' + visits + ' · ' + data.serviced + ' · ' + data.notes.trim();
  } else detail = 'AMC service date moved to ' + nextVisit;
  check(
    done === visits ||
      (validDate(nextVisit) &&
        nextVisit >= starts &&
        nextVisit <= ends &&
        nextVisit >= (service ? data.serviced : last || starts)),
    'Choose a next service date within the plan, after the last visit.'
  );

  return { done, nextVisit, detail };
}
