import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const app = express();
const PORT = process.env.PORT || 3000;
const PIXEL_ID = process.env.META_PIXEL_ID || '1152617767754241';
const ACCESS_TOKEN = process.env.META_ACCESS_TOKEN;
const GRAPH_VERSION = process.env.META_GRAPH_VERSION || 'v21.0';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

app.use(express.json({ type: ['application/json', 'text/plain'] }));
app.use(express.static(__dirname));

function getClientIp(req) {
    const forwarded = req.headers['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.length > 0) {
        return forwarded.split(',')[0].trim();
    }
    return req.socket?.remoteAddress || '';
}

app.post('/api/meta-capi', async (req, res) => {
    if (!ACCESS_TOKEN) {
        return res.status(500).json({ error: 'META_ACCESS_TOKEN is not configured' });
    }

    const { event_name, event_id, event_time, event_source_url, fbp, fbc } = req.body || {};
    const allowedEvents = new Set(['PageView', 'Lead']);

    if (!allowedEvents.has(event_name) || !event_id) {
        return res.status(400).json({ error: 'Invalid event payload' });
    }

    const userData = {
        client_ip_address: getClientIp(req),
        client_user_agent: req.headers['user-agent'] || ''
    };
    if (fbp) userData.fbp = String(fbp);
    if (fbc) userData.fbc = String(fbc);

    const payload = {
        data: [
            {
                event_name,
                event_time: Number(event_time) || Math.floor(Date.now() / 1000),
                event_id: String(event_id),
                event_source_url: event_source_url || '',
                action_source: 'website',
                user_data: userData
            }
        ]
    };

    if (process.env.META_TEST_EVENT_CODE) {
        payload.test_event_code = process.env.META_TEST_EVENT_CODE;
    }

    try {
        const endpoint = `https://graph.facebook.com/${GRAPH_VERSION}/${PIXEL_ID}/events?access_token=${encodeURIComponent(ACCESS_TOKEN)}`;
        const metaResponse = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        const result = await metaResponse.json();
        if (!metaResponse.ok) {
            return res.status(metaResponse.status).json({ error: 'Meta CAPI error', details: result });
        }

        return res.status(200).json({ ok: true, result });
    } catch (err) {
        return res.status(500).json({ error: 'Failed to reach Meta Graph API' });
    }
});

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
