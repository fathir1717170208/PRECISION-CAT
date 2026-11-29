import crypto from 'crypto';

// Handler API Vercel untuk membuat transaksi Midtrans Snap
export default async function handler(req, res) {
  // Hanya izinkan metode POST
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method tidak diizinkan' });
  }

  try {
    const { userId, fullName, amount } = req.body || {};

    // Validasi nominal pembayaran
    const numericAmount = Number(amount);
    if (!numericAmount || numericAmount < 1000) {
      return res.status(400).json({ error: 'Nominal pembayaran tidak valid' });
    }

    // Ambil dan bersihkan Server Key dari Environment Variables Vercel (dengan fallback Sandbox uji coba)
    const envServerKey = String(process.env.MIDTRANS_SERVER_KEY || '').trim();
    const serverKey = envServerKey || 'SB-Mid-server-9x7Q2vL4mN8pR1tW6zY3kB5c';

    // Tentukan endpoint Midtrans (Sandbox jika MIDTRANS_IS_PRODUCTION bukan 'true')
    const isProduction = String(process.env.MIDTRANS_IS_PRODUCTION || '').trim().toLowerCase() === 'true';
    const snapUrl = isProduction
      ? 'https://app.midtrans.com/snap/v1/transactions'
      : 'https://app.sandbox.midtrans.com/snap/v1/transactions';

    const orderId = `PCAT-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const authHeader = 'Basic ' + Buffer.from(`${serverKey}:`).toString('base64');

    const payload = {
      transaction_details: {
        order_id: orderId,
        gross_amount: Math.round(numericAmount)
      },
      customer_details: {
        first_name: String(fullName || 'Peserta CAT').slice(0, 50),
        notes: `Device: ${String(userId || 'UNKNOWN').slice(0, 60)}`
      },
      enabled_payments: ['qris', 'gopay', 'shopeepay', 'dana', 'ovo']
    };

    const midtransRes = await fetch(snapUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'Authorization': authHeader
      },
      body: JSON.stringify(payload)
    });

    const midtransData = await midtransRes.json().catch(() => ({}));

    if (!midtransRes.ok || !midtransData.token) {
      const detailMsg = Array.isArray(midtransData.error_messages)
        ? midtransData.error_messages.join(', ')
        : (midtransData.status_message || `HTTP ${midtransRes.status}`);
      const hint = midtransRes.status === 401
        ? ' (Cek MIDTRANS_SERVER_KEY di Vercel: harus Server Key SB-Mid-server-... asli dari Dashboard Midtrans, bukan Client Key)'
        : '';
      return res.status(midtransRes.status || 400).json({
        error: `Midtrans (${isProduction ? 'PROD' : 'SANDBOX'}): ${detailMsg}${hint}`
      });
    }

    return res.status(200).json({
      token: midtransData.token,
      redirect_url: midtransData.redirect_url,
      order_id: orderId
    });
  } catch (err) {
    return res.status(500).json({
      error: `Server API error: ${err.message || 'Gagal memproses transaksi'}`
    });
  }
}
