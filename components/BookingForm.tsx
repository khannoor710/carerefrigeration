import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, CalendarDays, CheckCircle2, Camera, MessageCircle, X } from 'lucide-react';
import { catalog } from '../config/catalog';
import { whatsapp } from '../config/links';
import { icons } from './Services';
import { source } from '../services/traffic';
import { generateBookingConfirmation } from '../services/geminiService';

const today = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10);

async function shrink(file: File) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024)
    throw Error();
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 840 / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  for (const q of [0.74, 0.52, 0.32]) {
    const data = canvas.toDataURL('image/jpeg', q);
    if (data.length < 190000) return data;
  }
  throw Error();
}
export default function BookingForm({ service, area }: { service: string; area: string }) {
  const [current, setCurrent] = useState(service);
  const [issue, select] = useState('');
  const [locality, changeArea] = useState(area);
  const [options, setOptions] = useState<{ staging: boolean; emailEnabled: boolean } | null>(null);
  const [photo, setPhoto] = useState('');
  const [working, setWorking] = useState(false);
  const [sending, send] = useState(false);
  const [error, setError] = useState('');
  const [receipt, confirm] = useState('');
  const [key, changeKey] = useState('');
  const [minDate, setMinDate] = useState('');
  const selected = catalog.find(x => x.name === current);
  useEffect(() => {
    setMinDate(today());
    const controller = new AbortController();
    fetch('/api/booking-options', { signal: controller.signal })
      .then(r => (r.ok ? r.json() : null))
      .then(setOptions)
      .catch(() => {});
    return () => controller.abort();
  }, []);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (working || sending) return;
    const data = new FormData(e.currentTarget);
    const get = (name: string) => String(data.get(name) || '').trim();
    setError('');
    if (!current || !locality.trim() || (!issue && !get('details')) || !get('name')) {
      setError('Choose a service, enter your name and area, then select or describe the issue.');
      return;
    }
    const requestKey = key || crypto.randomUUID();
    changeKey(requestKey);
    send(true);
    try {
      const result = await generateBookingConfirmation(
        get('name'),
        get('email'),
        get('phone'),
        current,
        [issue, get('details')].filter(Boolean).join(' · '),
        requestKey,
        get('website'),
        {
          locality: locality.trim(),
          preferredDate: get('date'),
          preferredTime: get('time'),
          photo,
          channel: source(),
        }
      );
      confirm(result);
      setPhoto('');
      changeKey(crypto.randomUUID());
      document.getElementById('booking')?.scrollIntoView();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Please retry or call us.');
    } finally {
      send(false);
    }
  }
  return (
    <section id="booking" className="blockspace request">
      <div className="wrap requestGrid">
        <div className="guide">
          <div className="eyebrow">Service request</div>
          <h2>
            Let’s arrange <br />a home visit.
          </h2>
          <p>
            Choose your appliance and tell us where you are. We’ll call to confirm the time and
            inspection charge.
          </p>
          <div className="callNote">
            <CalendarDays size={20} />
            Callback target · 2–3 business hours
          </div>
          <a
            className="textlink"
            href={whatsapp(current, locality, issue)}
            target="_blank"
            rel="noreferrer"
          >
            <MessageCircle size={19} />
            Continue on WhatsApp
          </a>
        </div>
        {receipt ? (
          <div className="requestCard" role="status">
            <CheckCircle2 size={42} color="#137c4b" />
            <h3>Request saved</h3>
            <p>{receipt}</p>
            <button
              className="textlink"
              onClick={() => {
                confirm('');
                select('');
                changeArea(area);
                setCurrent(service);
              }}
            >
              Request another service
            </button>
          </div>
        ) : (
          <form className="requestCard" onSubmit={submit}>
            {options?.staging && (
              <p className="testNote">
                Test only. Use sample details and photos. Email is restricted to the test inbox.
              </p>
            )}
            <input type="hidden" name="website" />
            <fieldset>
              <legend>What needs attention?</legend>
              <div className="choices">
                {catalog.map(({ name, short }, i) => {
                  const Icon = icons[i];
                  return (
                    <button
                      key={name}
                      type="button"
                      aria-pressed={current === name}
                      onClick={() => {
                        setCurrent(name);
                        select('');
                      }}
                    >
                      <Icon size={18} />
                      {short}
                    </button>
                  );
                })}
              </div>
            </fieldset>
            {selected && (
              <fieldset>
                <legend>{selected.short === 'Maintenance' ? 'Plan type' : 'Common issues'}</legend>
                <div className="choices issues">
                  {selected.issues.map(item => (
                    <button
                      type="button"
                      key={item}
                      aria-pressed={issue === item}
                      onClick={() => select(issue === item ? '' : item)}
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </fieldset>
            )}
            <label>
              {current === catalog[6].name ? 'Plan details' : 'Problem or details'}{' '}
              {issue && <small>· Optional</small>}
              <input
                name="details"
                key={current}
                maxLength={1200}
                required={!issue}
                placeholder={
                  issue
                    ? 'Add a model number or any other details'
                    : 'Select a problem above or describe it here'
                }
              />
            </label>
            <div className="pair">
              <label>
                Name
                <input
                  name="name"
                  required
                  autoComplete="name"
                  maxLength={100}
                  placeholder="Your name"
                />
              </label>
              <label>
                Mobile number
                <input
                  name="phone"
                  type="tel"
                  required
                  pattern="[+0-9 ]{10,18}"
                  autoComplete="tel"
                  placeholder="10-digit mobile"
                />
              </label>
            </div>
            <div className="pair">
              <label>
                Locality or PIN code
                <input
                  name="area"
                  required
                  maxLength={70}
                  value={locality}
                  onChange={e => changeArea(e.target.value)}
                  placeholder="e.g. Andheri West"
                />
              </label>
              <label>
                Email <small>· Optional</small>
                <input
                  name="email"
                  type="email"
                  autoComplete="email"
                  maxLength={254}
                  placeholder="For a confirmation"
                />
              </label>
            </div>
            <details className="extras">
              <summary>
                Preferred visit time and photo <small>· Optional</small>
              </summary>
              <div className="pair">
                <label>
                  Preferred date
                  <input
                    name="date"
                    type="date"
                    min={minDate}
                    onFocus={() => setMinDate(today())}
                  />
                </label>
                <label>
                  Preferred time
                  <select name="time">
                    <option value="">Any time</option>
                    <option>Morning</option>
                    <option>Afternoon</option>
                    <option>Evening</option>
                  </select>
                </label>
              </div>
              <div className="photoRow">
                <label className="upload">
                  <Camera size={18} />
                  {working ? 'Preparing…' : 'Attach appliance photo'}
                  <input
                    type="file"
                    className="sr-only"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={working || sending}
                    onChange={async e => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      setWorking(true);
                      setError('');
                      setPhoto('');
                      try {
                        setPhoto(await shrink(file));
                      } catch {
                        setError(
                          'Choose a smaller JPEG, PNG or WebP up to 8 MB, or submit without a photo.'
                        );
                      } finally {
                        setWorking(false);
                      }
                    }}
                  />
                </label>
                {photo && (
                  <>
                    <img src={photo} width={58} alt="Attachment preview" />
                    <button type="button" aria-label="Remove photo" onClick={() => setPhoto('')}>
                      <X />
                    </button>
                  </>
                )}
              </div>
              <small>
                JPEG, PNG or WebP up to 8 MB. Show only the appliance, without people or personal
                documents. Admins can view the photo for 30 days.
              </small>
            </details>
            {error && <p role="alert">{error}</p>}
            <button className="btn" disabled={working || sending}>
              {sending
                ? 'Saving…'
                : options?.staging
                  ? 'Submit test request'
                  : options?.emailEnabled === false
                    ? 'Save preview request'
                    : 'Request a callback'}
              <ArrowRight />
            </button>
            <small>
              We’ll use your details to handle this request. Your appointment will be confirmed
              separately.
            </small>
          </form>
        )}
      </div>
    </section>
  );
}
