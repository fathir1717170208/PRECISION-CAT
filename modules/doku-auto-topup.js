/* ============================================================================
   DOKU AUTO TOP-UP MODULE (MODULAR)
   - Mengganti link statis DOKU dengan API Dinamis (/api/create-doku-payment)
   - Auto-refresh saldo dari Cloud saat peserta kembali dari halaman DOKU
   ============================================================================ */

(function initDokuAutoTopup() {
    window.addBalance = async function () {
        if (!userState || !deviceLock) {
            showToast('Silakan masuk ke akun peserta terlebih dahulu.');
            return;
        }

        let finalAmount = Number(selectedTopupAmount);
        if (selectedTopupAmount === 'custom' || !finalAmount) {
            const inputRaw = prompt('Masukkan nominal Top-Up bebas (minimal Rp 10.000):', '50000');
            if (inputRaw === null) return;
            finalAmount = Math.round(Number(String(inputRaw).replace(/[^0-9]/g, '')) || 0);
            if (finalAmount < 10000) {
                showToast('Nominal top-up minimal Rp 10.000.');
                return;
            }
        }

        const btn = document.getElementById('btn-process-qris');
        const errBox = document.getElementById('qris-error-box');
        const errDetail = document.getElementById('qris-error-detail');

        if (btn) {
            btn.disabled = true;
            btn.textContent = 'Membuat tagihan DOKU...';
        }
        if (errBox) errBox.classList.add('hidden');

        try {
            const res = await fetch('/api/create-doku-payment', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    amount: finalAmount,
                    username: userState.name,
                    deviceId: deviceLock.deviceId
                })
            });

            const data = await res.json();
            if (!res.ok || !data.paymentUrl) {
                throw new Error(data.error || 'Gagal membuat sesi pembayaran DOKU.');
            }

            closeTopupModal();
            window.open(data.paymentUrl, '_blank', 'noopener,noreferrer');
            showToast('Halaman DOKU dibuka. Setelah bayar, saldo akan masuk otomatis!');
        } catch (err) {
            if (errBox && errDetail) {
                errDetail.textContent = err.message || 'Gagal menghubungi server pembayaran.';
                errBox.classList.remove('hidden');
            }
            showToast('Gagal memproses pembayaran DOKU.');
        } finally {
            if (btn) {
                btn.disabled = false;
                selectTopupOption(selectedTopupAmount);
            }
        }
    };

    // Otomatis sinkronkan saldo dari Cloud setiap kali peserta kembali ke tab website
    window.addEventListener('focus', () => {
        if (userState && !userState.isOwner) {
            if (typeof fetchDeviceAccountFromSupabase === 'function') fetchDeviceAccountFromSupabase();
            if (typeof fetchDeviceLockFromCloud === 'function') fetchDeviceLockFromCloud();
        }
    });
})();
