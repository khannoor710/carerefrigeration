/**
 * Generate HTML email template for customer confirmation
 */
export function generateCustomerEmailHTML(
  name,
  appliance,
  issue,
  confirmationMessage,
  bookingRef,
  staging = false
) {
  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Booking Confirmation - Care Refrigeration</title>
      <style>
        body {
          font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
          line-height: 1.6;
          color: #333;
          background-color: #f4f4f4;
          margin: 0;
          padding: 0;
        }
        .container {
          max-width: 600px;
          margin: 20px auto;
          background: white;
          border-radius: 8px;
          overflow: hidden;
          box-shadow: 0 2px 4px rgba(0,0,0,0.1);
        }
        .header {
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: white;
          padding: 30px 20px;
          text-align: center;
        }
        .header h1 {
          margin: 0;
          font-size: 28px;
        }
        .content {
          padding: 30px 20px;
        }
        .confirmation-box {
          background: #f8f9fa;
          border-left: 4px solid #667eea;
          padding: 15px;
          margin: 20px 0;
          border-radius: 4px;
        }
        .booking-details {
          background: #fff;
          border: 1px solid #e0e0e0;
          border-radius: 6px;
          padding: 20px;
          margin: 20px 0;
        }
        .booking-details h3 {
          margin-top: 0;
          color: #667eea;
        }
        .detail-row {
          display: flex;
          padding: 10px 0;
          border-bottom: 1px solid #f0f0f0;
        }
        .detail-row:last-child {
          border-bottom: none;
        }
        .detail-label {
          font-weight: bold;
          width: 140px;
          color: #666;
        }
        .detail-value {
          flex: 1;
          color: #333;
        }
        .booking-ref {
          background: #667eea;
          color: white;
          padding: 10px 15px;
          border-radius: 6px;
          font-size: 18px;
          font-weight: bold;
          text-align: center;
          margin: 20px 0;
        }
        .contact-info {
          background: #fffbea;
          border: 1px solid #ffd700;
          border-radius: 6px;
          padding: 15px;
          margin: 20px 0;
        }
        .contact-info h4 {
          margin-top: 0;
          color: #b8860b;
        }
        .footer {
          background: #f8f9fa;
          padding: 20px;
          text-align: center;
          color: #666;
          font-size: 14px;
        }
        .footer a {
          color: #667eea;
          text-decoration: none;
        }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>🛠️ Care Refrigeration</h1>
          <p>Your Trusted Appliance Repair Service</p>
        </div>
        
        <div class="content">
          <h2>Booking Confirmation</h2>
          
          <div class="confirmation-box">
            <p>${confirmationMessage.replace(/\n/g, '<br>')}</p>
          </div>
          
          <div class="booking-ref">
            📋 Booking Reference: ${bookingRef}
          </div>
          
          <div class="booking-details">
            <h3>📝 Service Request Details</h3>
            <div class="detail-row">
              <span class="detail-label">Customer Name:</span>
              <span class="detail-value">${name}</span>
            </div>
            <div class="detail-row">
              <span class="detail-label">Appliance Type:</span>
              <span class="detail-value">${appliance}</span>
            </div>
            <div class="detail-row">
              <span class="detail-label">Issue Description:</span>
              <span class="detail-value">${issue}</span>
            </div>
          </div>
          
          <div class="contact-info">
            <h4>📞 Need Immediate Assistance?</h4>
            <p><strong>Phone:</strong> +91 9819 124 194</p>
            <p><strong>Email:</strong> asadcare94@gmail.com</p>
            <p><strong>Address:</strong> Mumbai, Maharashtra, India</p>
          </div>
          
          <p style="margin-top: 30px; color: #666; font-size: 14px;">
            <strong>What happens next?</strong><br>
            ${staging ? 'This is a test. No callback or visit is scheduled.' : 'Our technical team will review your request and contact you within 2-3 business hours to arrange a visit.'}
          </p>
        </div>
        
        <div class="footer">
          <p>Thank you for choosing Care Refrigeration!</p>
          <p>
            <a href="tel:+919819124194">Call Us</a> | 
            <a href="mailto:asadcare94@gmail.com">Email Us</a>
          </p>
          <p style="margin-top: 15px; font-size: 12px; color: #999;">
            This is an automated confirmation email. Please do not reply to this email.
          </p>
        </div>
      </div>
    </body>
    </html>
  `;
}

/**
 * Generate HTML email template for business notification
 */
export function generateBusinessEmailHTML(
  name,
  appliance,
  issue,
  phone,
  email,
  bookingRef,
  staging = false
) {
  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>New Booking - Care Refrigeration</title>
      <style>
        body {
          font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
          line-height: 1.6;
          color: #333;
          background-color: #f4f4f4;
          margin: 0;
          padding: 0;
        }
        .container {
          max-width: 600px;
          margin: 20px auto;
          background: white;
          border-radius: 8px;
          overflow: hidden;
          box-shadow: 0 2px 4px rgba(0,0,0,0.1);
        }
        .header {
          background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%);
          color: white;
          padding: 30px 20px;
          text-align: center;
        }
        .header h1 {
          margin: 0;
          font-size: 28px;
        }
        .alert-badge {
          background: #ff4444;
          color: white;
          padding: 8px 15px;
          border-radius: 20px;
          font-size: 14px;
          font-weight: bold;
          display: inline-block;
          margin-top: 10px;
        }
        .content {
          padding: 30px 20px;
        }
        .booking-ref {
          background: #667eea;
          color: white;
          padding: 15px;
          border-radius: 6px;
          font-size: 20px;
          font-weight: bold;
          text-align: center;
          margin: 20px 0;
        }
        .customer-details {
          background: #fff;
          border: 2px solid #667eea;
          border-radius: 6px;
          padding: 20px;
          margin: 20px 0;
        }
        .customer-details h3 {
          margin-top: 0;
          color: #667eea;
        }
        .detail-row {
          padding: 12px 0;
          border-bottom: 1px solid #f0f0f0;
        }
        .detail-row:last-child {
          border-bottom: none;
        }
        .detail-label {
          font-weight: bold;
          color: #666;
          display: block;
          margin-bottom: 5px;
        }
        .detail-value {
          color: #333;
          font-size: 16px;
        }
        .action-buttons {
          margin: 30px 0;
          text-align: center;
        }
        .action-buttons a {
          display: inline-block;
          padding: 12px 30px;
          margin: 5px;
          background: #667eea;
          color: white;
          text-decoration: none;
          border-radius: 6px;
          font-weight: bold;
        }
        .action-buttons a:hover {
          background: #5568d3;
        }
        .urgent-notice {
          background: #fff3cd;
          border: 1px solid #ffc107;
          border-radius: 6px;
          padding: 15px;
          margin: 20px 0;
        }
        .urgent-notice h4 {
          margin-top: 0;
          color: #856404;
        }
        .footer {
          background: #f8f9fa;
          padding: 20px;
          text-align: center;
          color: #666;
          font-size: 14px;
        }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>🔔 New Booking Alert</h1>
          <p>Care Refrigeration - Admin Notification</p>
          <span class="alert-badge">ACTION REQUIRED</span>
        </div>
        
        <div class="content">
          <h2>New Service Request Received</h2>
          
          <div class="booking-ref">
            📋 Booking Reference: ${bookingRef}
          </div>
          
          <div class="customer-details">
            <h3>👤 Customer Information</h3>
            <div class="detail-row">
              <span class="detail-label">Customer Name:</span>
              <span class="detail-value">${name}</span>
            </div>
            ${
              phone
                ? `
            <div class="detail-row">
              <span class="detail-label">Phone Number:</span>
              <span class="detail-value"><a href="tel:${phone}">${phone}</a></span>
            </div>
            `
                : ''
            }
            ${
              email
                ? `
            <div class="detail-row">
              <span class="detail-label">Email Address:</span>
              <span class="detail-value"><a href="mailto:${email}">${email}</a></span>
            </div>
            `
                : ''
            }
            <div class="detail-row">
              <span class="detail-label">Appliance Type:</span>
              <span class="detail-value">${appliance}</span>
            </div>
            <div class="detail-row">
              <span class="detail-label">Issue Description:</span>
              <span class="detail-value">${issue}</span>
            </div>
            <div class="detail-row">
              <span class="detail-label">Submitted At:</span>
              <span class="detail-value">${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</span>
            </div>
          </div>
          
          <div class="urgent-notice">
            ${staging ? '<h4>Test request. No action required.</h4>' : '<h4>Response required</h4><p>Please contact the customer within 2-3 business hours.</p>'}
          </div>
          
          <div class="action-buttons">
            ${!staging && phone ? `<a href="tel:${phone}">📞 Call Customer</a>` : ''}
            ${!staging && email ? `<a href="mailto:${email}">✉️ Email Customer</a>` : ''}
          </div>
        </div>
        
        <div class="footer">
          <p>This is an automated notification from your website booking system.</p>
          <p style="margin-top: 10px; font-size: 12px; color: #999;">
            Care Refrigeration - Appliance Repair Services
          </p>
        </div>
      </div>
    </body>
    </html>
  `;
}
