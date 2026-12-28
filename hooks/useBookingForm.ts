import { useRef, useEffect, useState, useCallback, FormEvent } from 'react';
import { generateBookingConfirmation } from '../services/geminiService';
import { SERVICES } from '../constants';

interface FormState {
  name: string;
  email: string;
  phone: string;
  appliance: string;
  issue: string;
}

export const useBookingForm = (selection: { service: string }) => {
  const requestKey = useRef(crypto.randomUUID());
  const [formState, setFormState] = useState<FormState>({
    name: '',
    email: '',
    phone: '',
    appliance: SERVICES[0]?.title || '',
    issue: '',
  });
  const [isLoading, setIsLoading] = useState(false);
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (selection.service) {
      setConfirmation('');
      setFormState(prev => ({ ...prev, appliance: selection.service }));
    }
  }, [selection]);

  const setFormField = useCallback((field: keyof FormState, value: string) => {
    setFormState(prevState => ({ ...prevState, [field]: value }));
  }, []);

  const handleSubmit = useCallback(
    async (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const { name, email, phone, appliance, issue } = formState;

      if (!name.trim() || phone.replace(/\D/g, '').length < 10 || !appliance || !issue.trim()) {
        setError('Enter your name, a phone number with at least 10 digits and a description.');
        return;
      }

      // Basic email validation if provided
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        setError('Please enter a valid email address.');
        return;
      }

      setIsLoading(true);
      setError('');
      setConfirmation('');

      try {
        const result = await generateBookingConfirmation(
          name,
          email,
          phone,
          appliance,
          issue,
          requestKey.current,
          String(new FormData(e.currentTarget).get('website') || '')
        );
        requestKey.current = crypto.randomUUID();
        setFormState(prev => ({ ...prev, name: '', phone: '', email: '', issue: '' }));
        setConfirmation(result);
      } catch (err) {
        const errorMessage =
          err instanceof Error
            ? err.message
            : 'Sorry, something went wrong. Please try again later.';
        setError(errorMessage);
        console.error('Booking form error:', err);
      } finally {
        setIsLoading(false);
      }
    },
    [formState]
  );

  return {
    formState,
    setFormField,
    handleSubmit,
    isLoading,
    confirmation,
    reset: () => setConfirmation(''),
    error,
  };
};
