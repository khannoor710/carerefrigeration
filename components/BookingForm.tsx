import { useEffect, useState } from 'react';
import { SERVICES } from '../constants';
import { useBookingForm } from '../hooks/useBookingForm';

const BookingForm = ({ selection }: { selection: { service: string } }) => {
  const [staging, setStaging] = useState(false);
  const [emailEnabled, setEmailEnabled] = useState<boolean | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/booking-options', { signal: controller.signal })
      .then(async response => {
        if (response.ok) {
          const options = await response.json();
          setEmailEnabled(options.emailEnabled);
          setStaging(options.staging === true);
        }
      })
      .catch(() => {
        /* The form still works if notification settings are unavailable. */
      });
    return () => controller.abort();
  }, []);
  const { formState, setFormField, handleSubmit, isLoading, confirmation, reset, error } =
    useBookingForm(selection);

  return (
    <section id="booking" className="tint blockspace">
      <div className="container mx-auto px-6">
        <div className="text-center mb-8">
          <h2 className="text-4xl font-extrabold text-slate-900 tracking-tight">
            Request a callback
          </h2>
          <p className="mt-4 text-lg text-slate-600 max-w-2xl mx-auto">
            {emailEnabled === false
              ? 'Preview only. Requests are saved here without sending emails or arranging callbacks.'
              : staging
                ? 'Use sample details only. Both notifications go to the approved test inbox. Leave email blank to test business notifications only.'
                : 'Fill out the form below to request a service visit.'}
          </p>
        </div>

        <div className="max-w-2xl mx-auto bg-white rounded-xl shadow-lg p-8">
          {!confirmation ? (
            <form onSubmit={handleSubmit} className="space-y-6">
              <input
                type="text"
                hidden
                name="website"
                tabIndex={-1}
                autoComplete="off"
                aria-label="Leave empty"
              />
              <div>
                <label htmlFor="name" className="block text-sm font-medium text-slate-700">
                  Full Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  id="name"
                  maxLength={100}
                  required
                  value={formState.name}
                  onChange={e => setFormField('name', e.target.value)}
                  className="mt-1 block w-full px-4 py-3 border border-slate-300 rounded-md shadow-sm focus:outline-none focus:ring-brand-secondary focus:border-brand-secondary"
                  placeholder="John Doe"
                />
              </div>

              <div>
                <label htmlFor="email" className="block text-sm font-medium text-slate-700">
                  Email Address{' '}
                  <span className="text-slate-400">
                    (Optional
                    {staging
                      ? ' to test customer email'
                      : emailEnabled === true
                        ? ' for a confirmation email'
                        : ''}
                    )
                  </span>
                </label>
                <input
                  type="email"
                  id="email"
                  maxLength={254}
                  value={formState.email}
                  onChange={e => setFormField('email', e.target.value)}
                  className="mt-1 block w-full px-4 py-3 border border-slate-300 rounded-md shadow-sm focus:outline-none focus:ring-brand-secondary focus:border-brand-secondary"
                  placeholder="john@example.com"
                />
              </div>

              <div>
                <label htmlFor="phone" className="block text-sm font-medium text-slate-700">
                  Phone Number <span className="text-slate-400">*</span>
                </label>
                <input
                  type="tel"
                  id="phone"
                  required
                  autoComplete="tel"
                  pattern="[+0-9 ]{10,18}"
                  value={formState.phone}
                  onChange={e => setFormField('phone', e.target.value)}
                  className="mt-1 block w-full px-4 py-3 border border-slate-300 rounded-md shadow-sm focus:outline-none focus:ring-brand-secondary focus:border-brand-secondary"
                  placeholder="+91 98765 43210"
                />
              </div>

              <div>
                <label htmlFor="appliance" className="block text-sm font-medium text-slate-700">
                  Service <span className="text-red-500">*</span>
                </label>
                <select
                  id="appliance"
                  required
                  value={formState.appliance}
                  onChange={e => setFormField('appliance', e.target.value)}
                  className="mt-1 block w-full px-4 py-3 border border-slate-300 rounded-md shadow-sm focus:outline-none focus:ring-brand-secondary focus:border-brand-secondary bg-white"
                >
                  {SERVICES.map(service => (
                    <option key={service.title} value={service.title}>
                      {service.title}
                    </option>
                  ))}
                  <option>Annual maintenance plan</option>
                </select>
              </div>
              <div>
                <label htmlFor="issue" className="block text-sm font-medium text-slate-700">
                  How can we help? <span className="text-red-500">*</span>
                </label>
                <textarea
                  id="issue"
                  maxLength={2000}
                  rows={4}
                  required
                  value={formState.issue}
                  onChange={e => setFormField('issue', e.target.value)}
                  className="mt-1 block w-full px-4 py-3 border border-slate-300 rounded-md shadow-sm focus:outline-none focus:ring-brand-secondary focus:border-brand-secondary"
                  placeholder="My fridge is not cooling and making a loud noise."
                ></textarea>
              </div>

              {error && (
                <p role="alert" className="text-red-600 text-sm">
                  {error}
                </p>
              )}

              <div>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full flex justify-center py-3 px-4 border border-transparent rounded-md shadow-sm text-lg font-semibold text-white bg-brand-primary hover:bg-brand-primary-dark focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-secondary disabled:bg-slate-400 disabled:cursor-not-allowed transition-all"
                >
                  {isLoading
                    ? 'Sending request…'
                    : emailEnabled === false
                      ? 'Save preview request'
                      : staging
                        ? 'Submit test request'
                        : 'Request a callback'}
                </button>
              </div>
            </form>
          ) : (
            <div role="status" className="text-center">
              <h3 className="text-2xl font-bold text-slate-800 mb-4">Thank You!</h3>
              <p className="text-slate-600 whitespace-pre-wrap">{confirmation}</p>
              <button className="mt-4 text-brand-primary font-bold" onClick={reset}>
                Request another service
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

export default BookingForm;
