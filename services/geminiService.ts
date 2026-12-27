/**
 * Custom error for API-related issues
 */
export class GeminiServiceError extends Error {
  constructor(
    message: string,
    public readonly cause?: unknown
  ) {
    super(message);
    this.name = 'GeminiServiceError';
  }
}

export async function generateBookingConfirmation(
  name: string,
  email: string,
  phone: string,
  appliance: string,
  issue: string,
  requestKey: string,
  website: string,
  details: {
    locality: string;
    preferredDate: string;
    preferredTime: string;
    photo: string;
    channel: string;
  }
): Promise<string> {
  const apiUrl = `/api/ai/booking-confirmation`;

  try {
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Idempotency-Key': requestKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name, email, phone, appliance, issue, website, ...details }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
      throw new GeminiServiceError(
        errorData.error || `API request failed with status ${response.status}`
      );
    }

    const data = await response.json();

    if (!data.success || !data.confirmation) {
      throw new GeminiServiceError('Invalid response from API');
    }

    return data.confirmation;
  } catch (error) {
    console.error('Error generating confirmation:', error);

    if (error instanceof GeminiServiceError) {
      throw error;
    }

    // Network or fetch errors - provide fallback
    throw new GeminiServiceError(
      'Unable to connect to booking service. Please try again or call us directly.',
      error
    );
  }
}
