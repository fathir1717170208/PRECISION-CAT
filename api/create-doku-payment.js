const crypto = require('crypto');

module.exports = async function handler(req, res) {
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    try {
        const { amount, username, deviceId } = req.body || {};
        const cleanAmount = Math.round(Number(amount) || 0);

        if (!cleanAmount || cleanAmount < 10000) {
            return res.status(400).json({ error: 'Nominal top-up minimal Rp 10.000.' });
        }
        if (!username || !deviceId) {
            return res.status(400).json({ error: 'Data akun peserta tidak lengkap.' });
        }

        const CLIENT_ID = process.env.DOKU_CLIENT_ID;
        const SECRET_KEY = process.env.DOKU_SECRET_KEY;
        const FIREBASE_DB_URL = process.env.FIREBASE_DB_URL || 'https://cat-akpol-default-rtdb.asia-southeast1.firebasedatabase.app';
        const IS_SANDBOX = process.env.DOKU_ENV === 'sandbox';

        if (!CLIENT_ID || !SECRET_KEY) {
            return res.status(500).json({ error: 'DOKU_CLIENT_ID / DOKU_SECRET_KEY belum diatur di Vercel.' });
        }

        const invoiceNumber = `PCAT-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
        const requestId = crypto.randomUUID();
        const requestTimestamp = new Date().toISOString().slice(0, 19) + 'Z';
        const requestTarget = '/checkout/v1/payment';
        const baseUrl = IS_SANDBOX ? 'https://api-sandbox.doku.com' : 'https://api.doku.com';

        const payload = {
            order: {
                amount: cleanAmount,
                invoice_number: invoiceNumber,
                currency: 'IDR',
                callback_url: req.headers.origin || 'https://precision-cat-academy.vercel.app'
            },
            payment: {
                payment_due_date: 60
            },
            customer: {
                name: String(username).slice(0, 50),
                email: `${String(deviceId).toLowerCase()}@precisioncat.id`
            }
        };

        const bodyString = JSON.stringify(payload);
        const digest = crypto.createHash('sha256').update(bodyString, 'utf8').digest('base64');

        const componentSignature = [
            `Client-Id:${CLIENT_ID}`,
            `Request-Id:${requestId}`,
            `Request-Timestamp:${requestTimestamp}`,
            `Request-Target:${requestTarget}`,
            `Digest:${digest}`
        ].join('\n');

        const hmac = crypto.createHmac('sha256', SECRET_KEY).update(componentSignature).digest('base64');
        const signature = `HMACSHA256=${hmac}`;

        // 1. Simpan transaksi PENDING di Firebase agar webhook tahu milik akun mana
        await fetch(`${FIREBASE_DB_URL}/doku_transactions/${invoiceNumber}.json`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                invoiceNumber,
                deviceId,
                username,
                amount: cleanAmount,
                status: 'PENDING',
                createdAt: Date.now()
            })
        });

        // 2. Request link pembayaran ke DOKU Checkout API
        const dokuRes = await fetch(`${baseUrl}${requestTarget}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Client-Id': CLIENT_ID,
                'Request-Id': requestId,
                'Request-Timestamp': requestTimestamp,
                'Signature': signature
            },
            body: bodyString
        });

        const dokuData = await dokuRes.json();
        const paymentUrl = dokuData?.response?.payment?.url;

        if (!dokuRes.ok || !paymentUrl) {
            return res.status(502).json({
                error: dokuData?.error?.message || 'Gagal membuat link pembayaran DOKU.',
                detail: dokuData
            });
        }

        return res.status(200).json({ paymentUrl, invoiceNumber });
    } catch (err) {
        return res.status(500).json({ error: err.message || 'Internal Server Error' });
    }
};
