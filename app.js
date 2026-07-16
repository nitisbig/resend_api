// load .env locally; on Render/production, env vars are injected by the platform
try {
  process.loadEnvFile();
} catch {}

const express = require('express');
const { Resend } = require('resend');

const app = express();
app.use(express.json());

// CORS — allow the frontend (hosted on a different platform) to call this API
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', process.env.ALLOWED_ORIGIN || '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

const resend = new Resend(process.env.RESEND_API_KEY);

// health check (used by Render)
app.get('/health', (req, res) => res.json({ status: 'ok' }));

// POST /api/v1/resend/send
app.post('/api/v1/resend/send', async (req, res) => {
  const { email } = req.body;

  if (!email) {
    return res.status(400).json({ error: 'email is required' });
  }

  try {
    const { data, error } = await resend.emails.send({
      from: process.env.RESEND_FROM_EMAIL || 'onboarding@resend.dev',
      to: email,
      subject: 'Thanks for subscribing!',
      html: '<h1>Thanks for subscribing!</h1><p>We\'re glad to have you on board.</p>',
    });

    if (error) {
      return res.status(500).json({ error });
    }

    return res.status(200).json({ message: 'Email sent', data });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
