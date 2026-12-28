import { generateCustomerEmailHTML, generateBusinessEmailHTML } from './emailTemplates.js';
import { createTransport } from 'nodemailer';
import { Resend } from 'resend';
import { staging } from '../loadEnv.js';
const prefix = staging ? '[STAGING TEST] ' : '';

/**
 * Email Service for Care Refrigeration
 * Handles sending booking confirmations to customers and notifications to business
 * Supports:
 * - Resend API (for Railway production - recommended)
 * - Gmail SMTP (for local development only)
 */

// Initialize Resend if API key is available
let resend = null;
if (process.env.RESEND_API_KEY) {
  resend = new Resend(process.env.RESEND_API_KEY);
  console.log('📧 Email service: Resend API (Railway-compatible)');
} else if (process.env.EMAIL_SERVICE === 'gmail') {
  console.log('📧 Email service: Gmail SMTP (Local only)');
} else {
  console.warn('⚠️  No email service configured');
}

/**
 * Create email transporter based on environment configuration
 */
function createTransporter() {
  // For Gmail SMTP (recommended for local development)
  if (process.env.EMAIL_SERVICE === 'gmail') {
    return createTransport({
      service: 'gmail',
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASSWORD, // Use App Password, not regular password
      },
    });
  }

  // For custom SMTP server
  if (process.env.SMTP_HOST) {
    return createTransport({
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT || '587'),
      secure: process.env.SMTP_SECURE === 'true', // true for 465, false for other ports
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASSWORD,
      },
    });
  }

  // For development: Use Ethereal (fake SMTP for testing)
  // This won't send real emails but will show you what they'd look like
  console.warn('⚠️  No email configuration found. Emails will not be sent.');
  console.warn('📧 To enable emails, configure EMAIL_SERVICE or SMTP settings in .env.local');
  return null;
}

/**
 * Send confirmation email to customer
 */
export async function sendCustomerEmail(customerData) {
  const { name, appliance, issue, confirmationMessage, bookingRef } = customerData;
  const email = staging && customerData.email ? process.env.STAGING_INBOX : customerData.email;

  if (!email) {
    console.log('⚠️  No customer email provided. Skipping customer email.');
    return { success: false, message: 'No customer email provided' };
  }

  // Use Resend if available (for Railway production)
  if (resend && process.env.RESEND_API_KEY) {
    try {
      const { data, error } = await resend.emails.send({
        from: process.env.EMAIL_FROM || 'onboarding@resend.dev',
        to: email,
        subject: `${prefix}Service Request Received - ${bookingRef}`,
        html: generateCustomerEmailHTML(
          name,
          appliance,
          issue,
          confirmationMessage,
          bookingRef,
          staging
        ),
      });

      if (error) {
        console.error('❌ Resend error:', error?.name || 'Provider error');
        return {
          success: false,
          error: error.message,
          message: 'Failed to send confirmation email',
        };
      }

      console.log('✅ Customer email sent via Resend:', data.id);
      return {
        success: true,
        messageId: data.id,
        message: 'Confirmation email sent to customer',
      };
    } catch (error) {
      console.error('❌ Error sending customer email:', error?.name || 'Provider error');
      return {
        success: false,
        error: error.message,
        message: 'Failed to send confirmation email',
      };
    }
  }

  // Fallback to Gmail SMTP (for local development only)
  const transporter = createTransporter();

  if (!transporter) {
    console.log('📧 Email not configured. Skipping customer email.');
    return { success: false, message: 'Email service not configured' };
  }

  try {
    const mailOptions = {
      from: `"Care Refrigeration" <${process.env.EMAIL_USER || 'noreply@carerefrigeration.com'}>`,
      to: email,
      subject: `${prefix}Service Request Received - ${bookingRef}`,
      html: generateCustomerEmailHTML(
        name,
        appliance,
        issue,
        confirmationMessage,
        bookingRef,
        staging
      ),
      text: confirmationMessage, // Plain text fallback
    };

    const info = await transporter.sendMail(mailOptions);
    console.log('✅ Customer email sent via Gmail:', info.messageId);

    return {
      success: true,
      messageId: info.messageId,
      message: 'Confirmation email sent to customer',
    };
  } catch (error) {
    console.error('❌ Error sending customer email:', error?.name || 'Provider error');
    return {
      success: false,
      error: error.message,
      message: 'Failed to send confirmation email',
    };
  }
}

/**
 * Send notification email to business owner
 */
export async function sendBusinessEmail(bookingData) {
  const businessEmail = staging ? process.env.STAGING_INBOX : process.env.BUSINESS_EMAIL;

  if (!businessEmail) {
    console.log('⚠️  BUSINESS_EMAIL not configured. Skipping business notification.');
    return { success: false, message: 'Business email not configured' };
  }

  const { name, email, phone, appliance, issue, bookingRef } = bookingData;

  // Use Resend if available (for Railway production)
  if (resend && process.env.RESEND_API_KEY) {
    try {
      const { data, error } = await resend.emails.send({
        from: process.env.EMAIL_FROM || 'onboarding@resend.dev',
        to: businessEmail,
        subject: `${prefix}🚨 New Service Request - ${bookingRef}`,
        html: generateBusinessEmailHTML(name, appliance, issue, phone, email, bookingRef, staging),
      });

      if (error) {
        console.error('❌ Resend error:', error?.name || 'Provider error');
        return {
          success: false,
          error: error.message,
          message: 'Failed to send business notification',
        };
      }

      console.log('✅ Business notification sent via Resend:', data.id);
      return {
        success: true,
        messageId: data.id,
        message: 'Notification sent to business',
      };
    } catch (error) {
      console.error('❌ Error sending business email:', error?.name || 'Provider error');
      return {
        success: false,
        error: error.message,
        message: 'Failed to send business notification',
      };
    }
  }

  // Fallback to Gmail SMTP (for local development only)
  const transporter = createTransporter();

  if (!transporter) {
    console.log('📧 Email not configured. Skipping business notification.');
    return { success: false, message: 'Email service not configured' };
  }

  try {
    const mailOptions = {
      from: `"Care Refrigeration System" <${process.env.EMAIL_USER || 'system@carerefrigeration.com'}>`,
      to: businessEmail,
      subject: `${prefix}🚨 New Service Request - ${bookingRef}`,
      html: generateBusinessEmailHTML(name, appliance, issue, phone, email, bookingRef, staging),
      text: `New booking received!\n\nReference: ${bookingRef}\nCustomer: ${name}\nAppliance: ${appliance}\nIssue: ${issue}\n${phone ? `Phone: ${phone}` : ''}\n${email ? `Email: ${email}` : ''}`,
    };

    const info = await transporter.sendMail(mailOptions);
    console.log('✅ Business notification sent via Gmail:', info.messageId);

    return {
      success: true,
      messageId: info.messageId,
      message: 'Notification sent to business',
    };
  } catch (error) {
    console.error('❌ Error sending business email:', error?.name || 'Provider error');
    return {
      success: false,
      error: error.message,
      message: 'Failed to send business notification',
    };
  }
}

/**
 * Send both customer and business emails
 */
export async function sendBookingEmails(bookingData) {
  const [business, customer] = await Promise.allSettled([
    sendBusinessEmail(bookingData),
    bookingData.email ? sendCustomerEmail(bookingData) : null,
  ]);
  return { business: business.value, customer: customer.value };
}
