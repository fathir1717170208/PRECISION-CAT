export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method tidak diizinkan' });
  }

  try {
    const { userId, email, fullName, amount } = req.body;
    const nominal = parseInt(amount, 10);

    if (!nominal || nominal < 10000) {
      return res.status(400).json({ error: 'Nominal top-up tidak valid' });
    }

    const orderId = `PCAT-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const isProduction = process.env.MIDTRANS_IS_PRODUCTION === 'true';
    const endpoint = isProduction
      ? 'https://app.midtrans.com/snap/v1/transactions'
      : 'https://app.sandbox.midtrans.com/snap/v1/transactions';

    const authHeader = Buffer.from(`${process.env.MIDTRANS_SERVER_KEY}:`).toString('base64');

    const midtransRes = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'Authorization': `Basic ${authHeader}`
      },
      body: JSON.stringify({
        transaction_details: {
          order_id: orderId,
          gross_amount: nominal
        },
        enabled_payments: ['other_qris', 'gopay', 'shopeepay'],
        customer_details: {
          first_name: fullName || 'Peserta Precision CAT',
          email: email || 'peserta@precisioncat.id'
        },
        item_details: [
          {
            id: `TOPUP-${nominal}`,
            price: nominal,
            quantity: 1,
            name: `Top-Up Saldo Precision CAT (Rp ${nominal.toLocaleString('id-ID')})`
          }
        ]
      })
    });

    const data = await midtransRes.json();
    if (!midtransRes.ok) {
      return res.status(400).json({ error: data.error_messages || 'Gagal membuat transaksi QRIS' });
    }

    return res.status(200).json({ token: data.token, order_id: orderId });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
