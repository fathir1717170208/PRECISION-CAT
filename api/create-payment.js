// =========================================================================
// FILE: api/create-payment.js
// Vercel Serverless Function — Pembuat Transaksi Midtrans Snap (QRIS)
// Wajib pasang Environment Variable di Vercel:
//   MIDTRANS_SERVER_KEY = SB-Mid-server-xxxxxxxxxxxxxxxxxxxx
//   MIDTRANS_IS_PRODUCTION = false (untuk Sandbox)
// =========================================================================

export default async function handler(req, res) {
    // Izinkan CORS bila dipanggil dari domain frontend
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method tidak diizinkan. Gunakan POST.' });
    }

    try {
        const serverKey = (process.env.MIDTRANS_SERVER_KEY || '').trim();
        if (!serverKey) {
            return res.status(500).json({
                error: 'MIDTRANS_SERVER_KEY belum dipasang di Environment Variables Vercel.'
            });
        }

        const isProduction = String(process.env.MIDTRANS_IS_PRODUCTION || '').toLowerCase() === 'true';
        const snapApiUrl = isProduction
            ? 'https://app.midtrans.com/snap/v1/transactions'
            : 'https://app.sandbox.midtrans.com/snap/v1/transactions';

        const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
        const grossAmount = Math.max(1000, Math.round(Number(body.amount) || 77000));
        const cleanName = String(body.fullName || 'Peserta Precision').replace(/[^a-zA-Z0-9\s]/g, '').trim() || 'Peserta Precision';
        const userId = String(body.userId || 'DEV-GUEST').slice(0, 32);

        // Order ID unik maksimal 50 karakter sesuai aturan Midtrans
        const orderId = `PCAT-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;

        const payload = {
            transaction_details: {
                order_id: orderId,
                gross_amount: grossAmount
            },
            enabled_payments: [
                'other_qris',
                'qris',
                'gopay',
                'shopeepay'
            ],
            item_details: [
                {
                    id: `TOPUP-${grossAmount}`,
                    price: grossAmount,
                    quantity: 1,
                    name: `Top-Up Saldo Precision CAT (${userId})`.slice(0, 50)
                }
            ],
            customer_details: {
                first_name: cleanName.slice(0, 40),
                email: `${userId.toLowerCase().replace(/[^a-z0-9]/g, '')}@precision-cat.id`
            }
        };

        const authString = Buffer.from(`${serverKey}:`).toString('base64');

        const midtransRes = await fetch(snapApiUrl, {
            method: 'POST',
            headers: {
                'Accept': 'application/json',
                'Content-Type': 'application/json',
                'Authorization': `Basic ${authString}`
            },
            body: JSON.stringify(payload)
        });

        const midtransData = await midtransRes.json().catch(() => ({}));

        if (!midtransRes.ok || !midtransData.token) {
            const errMsg = Array.isArray(midtransData.error_messages)
                ? midtransData.error_messages.join(', ')
                : (midtransData.status_message || 'Midtrans menolak permintaan transaksi.');
            return res.status(midtransRes.status || 400).json({
                error: `Midtrans Error: ${errMsg}`
            });
        }

        return res.status(200).json({
            token: midtransData.token,
            redirect_url: midtransData.redirect_url || null,
            order_id: orderId,
            simulated: false
        });
    } catch (err) {
        return res.status(500).json({
            error: `Gagal memproses transaksi Midtrans: ${err.message || 'Internal Server Error'}`
        });
    }
}
