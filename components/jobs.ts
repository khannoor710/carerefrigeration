export type Entry = {
  locality: string;
  preferredDate: string;
  preferredTime: string;
  channel: string;
  amount: number | null;
  hasPhoto: number;
  technicianId: number | null;
  visitAt: number | null;
  duration: number;
  followUpAt: number | null;
  followUpNote: string;
  completedAt: number | null;
  ref: string;
  name: string;
  email: string;
  phone: string;
  appliance: string;
  issue: string;
  notes: string;
  status: string;
  created: string;
  version: number;
  businessMail: string;
  customerMail: string;
};
export type Technician = { id: number; name: string; active: number };
export const technician = (team: Technician[], entry: Entry) =>
  team.find(t => t.id === entry.technicianId)?.name || 'Unassigned';
export const clock = (ms: number) =>
  new Date(ms).toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
export async function admin<T>(path: string, body?: object, method = 'PATCH'): Promise<T> {
  const response = await fetch(
    '/api/admin/' + path,
    body
      ? { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : {}
  );
  if (response.status === 401) {
    location.reload();
    throw Error('Sign in again.');
  }
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw Error(result.error || 'Could not save changes. Please retry.');
  }
  return response.json();
}
export type BoardProps = {
  entries: Entry[];
  team: Technician[];
  open: (ref: string) => void;
  now: number;
};
