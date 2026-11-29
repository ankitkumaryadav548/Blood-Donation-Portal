const https = require('https');

/**
 * Send an email via Brevo's HTTPS transactional API (works on Render free tier).
 * @param {Object} options - Email options ({ email, subject, message, html }).
 */
const sendEmail = async (options) => {
  const apiKey = process.env.BREVO_API_KEY || process.env.EMAIL_PASS;
  if (!apiKey) {
    throw new Error('BREVO_API_KEY or EMAIL_PASS must be configured in environment variables');
  }

  const senderEmail = process.env.EMAIL_USER || 'ankityadav02032003@gmail.com';
  const data = JSON.stringify({
    sender: {
      name: process.env.FROM_NAME || 'Blood Donation Portal',
      email: senderEmail,
    },
    to: [{ email: options.email }],
    subject: options.subject,
    textContent: options.message,
    htmlContent: options.html,
  });

  const apiOptions = {
    hostname: 'api.brevo.com',
    path: '/v3/smtp/email',
    method: 'POST',
    headers: {
      'api-key': apiKey,
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(data),
    },
  };

  return new Promise((resolve, reject) => {
    const req = https.request(apiOptions, (res) => {
      let body = '';
      res.on('data', (chunk) => {
        body += chunk;
      });
      res.on('end', () => {
        let response = {};
        try {
          response = body ? JSON.parse(body) : {};
        } catch {
          response = { message: body };
        }

        if (res.statusCode >= 200 && res.statusCode < 300) {
          console.log('Email sent via Brevo API:', response.messageId);
          resolve(response);
        } else {
          console.error('Brevo API Error:', response);
          reject(new Error(response.message || `Email sending failed (${res.statusCode})`));
        }
      });
    });

    req.on('error', (error) => {
      console.error('HTTPS Request Error:', error);
      reject(error);
    });

    req.write(data);
    req.end();
  });
};

module.exports = sendEmail;

