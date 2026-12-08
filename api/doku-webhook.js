module.exports = async function handler(req, res) {
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    try {
        const body = req.body || {};
        const status = body?.transaction?.status;
        const invoiceNumber = body?.order?.invoice_number;
        const paidAmount = Math.round(Number(body?.order?.amount || 0));

        if (!invoiceNumber) {
            return res.status(400).json({ error: 'Invoice number tidak ditemukan.' });
        }

        // Abaikan jika status belum SUCCESS
        if (status !== 'SUCCESS') {
            return res.status(200).json({ received: true, ignoredStatus: status });
        }

        const FIREBASE_DB_URL = process.env.FIREBASE_DB_URL || 'https://cat-akpol-default-rtdb.asia-southeast1.firebasedatabase.app';
        const SUPABASE_URL = process.env.SUPABASE_URL || 'https://ydauobjtxtgalzbkhlbn.supabase.co';
        const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY;

        // 1. Cek data transaksi di Firebase
        const txRes = await fetch(`${FIREBASE_DB_URL}/doku_transactions/${encodeURIComponent(invoiceNumber)}.json`);
        const txData = await txRes.json();

        if (!txData || !txData.deviceId) {
            return res.status(404).json({ error: 'Transaksi tidak ditemukan di database.' });
        }

        // Cegah saldo masuk ganda jika DOKU mengirim webhook ulang
        if (txData.status === 'PAID') {
            return res.status(200).json({ received: true, alreadyProcessed: true });
        }

        const { deviceId, username } = txData;
        const creditAmount = paidAmount || Number(txData.amount || 0);

        // 2. Tambah saldo di Firebase (device_locks)
        const lockRes = await fetch(`${FIREBASE_DB_URL}/device_locks/${encodeURIComponent(deviceId)}.json`);
        const lockData = (await lockRes.json()) || {};
        const newFirebaseBalance = Number(lockData.boundBalance || 0) + creditAmount;

        await fetch(`${FIREBASE_DB_URL}/device_locks/${encodeURIComponent(deviceId)}.json`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                boundBalance: newFirebaseBalance,
                updatedAt: Date.now()
            })
        });

        // 3. Tambah saldo di Supabase (device_accounts)
        if (SUPABASE_URL && SUPABASE_KEY) {
            const supaHeaders = {
                'apikey': SUPABASE_KEY,
                'Authorization': `Bearer ${SUPABASE_KEY}`,
                'Content-Type': 'application/json'
            };

            const accRes = await fetch(
                `${SUPABASE_URL}/rest/v1/device_accounts?device_id=eq.${encodeURIComponent(deviceId)}&select=balance`,
                { headers: supaHeaders }
            );
            const accRows = await accRes.json();

            if (Array.isArray(accRows) && accRows.length > 0) {
                const newSupaBalance = Number(accRows[0].balance || 0) + creditAmount;
                await fetch(
                    `${SUPABASE_URL}/rest/v1/device_accounts?device_id=eq.${encodeURIComponent(deviceId)}`,
                    {
                        method: 'PATCH',
                        headers: { ...supaHeaders, 'Prefer': 'return=minimal' },
                        body: JSON.stringify({
                            balance: newSupaBalance,
                            updated_at: new Date().toISOString()
                        })
                    }
                );
            }
        }

        // 4. Tandai transaksi LUNAS (PAID)
        await fetch(`${FIREBASE_DB_URL}/doku_transactions/${encodeURIComponent(invoiceNumber)}.json`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                status: 'PAID',
                paidAt: Date.now()
            })
        });

        return res.status(200).json({ received: true, credited: creditAmount, username });
    } catch (err) {
        return res.status(500).json({ error: err.message || 'Webhook Error' });
    }
};
