/* ============================================================================
   DOKU AUTO TOP-UP MODULE (MODULAR)
   - Input nominal bebas langsung di dalam modal (tanpa prompt browser)
   - Validasi nominal sebelum panggil /api/create-doku-payment
   - Auto-refresh saldo dari Cloud saat kembali ke halaman
   ============================================================================ */

(function initDokuAutoTopup() {
    function ensureCustomAmountBox() {
        const modal = document.getElementById('modal-topup');
        const procBtn = document.getElementById('btn-process-qris');
        if (!modal || !procBtn) return null;

        let wrap = document.getElementById('doku-custom-amount-wrap');
        if (!wrap) {
            wrap = document.createElement('div');
            wrap.id = 'doku-custom-amount-wrap';
            wrap.className = 'hidden space-y-1.5 p-3.5 rounded-xl bg-[#FAF8F4] border-2 border-[#B45309]/40';
            wrap.innerHTML = `
                <label for="doku-custom-amount-input" class="block text-xs font-semibold uppercase tracking-wider text-[#92400E]">
                    Nominal Bebas (Rp) *
                </label>
                <input
                    type="number"
                    id="doku-custom-amount-input"
                    min="10000"
                    step="1000"
                    placeholder="Contoh: 25000 atau 100000"
                    class="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#D6CCBE] font-mono-code text-sm font-bold text-[#1F1A17] focus:border-[#B45309] focus:outline-none"
                />
                <p class="text-[11px] text-[#6E655D]">Minimal Rp 10.000. Ubah angka di kolom ini sesuai nominal yang ingin dibayar.</p>
            `;
            procBtn.parentNode.insertBefore(wrap, procBtn);

            const inp = document.getElementById('doku-custom-amount-input');
            if (inp) {
                inp.addEventListener('input', () => {
                    const val = Math.round(Number(inp.value) || 0);
                    procBtn.textContent = val >= 10000
                        ? `Lanjutkan Pembayaran DOKU (Rp ${val.toLocaleString('id-ID')})`
                        : 'Lanjutkan Top-Up Nominal Bebas (DOKU)';
                });
            }
        }
        return wrap;
    }

    const origSelectOption = window.selectTopupOption;
    window.selectTopupOption = function (optionKey) {
        if (typeof origSelectOption === 'function') {
            origSelectOption(optionKey);
        }
        const wrap = ensureCustomAmountBox();
        const procBtn = document.getElementById('btn-process-qris');
        if (!wrap) return;

        if (optionKey === 'custom') {
            wrap.classList.remove('hidden');
            const inp = document.getElementById('doku-custom-amount-input');
            if (inp) {
                if (!inp.value) inp.value = '50000';
                const val = Math.round(Number(inp.value) || 0);
                if (procBtn) {
                    procBtn.textContent = val >= 10000
                        ? `Lanjutkan Pembayaran DOKU (Rp ${val.toLocaleString('id-ID')})`
                        : 'Lanjutkan Top-Up Nominal Bebas (DOKU)';
                }
                setTimeout(() => inp.focus(), 50);
            }
        } else {
            wrap.classList.add('hidden');
        }
    };

    window.addBalance = async function () {
        if (!userState || !deviceLock) {
            showToast('Silakan masuk ke akun peserta terlebih dahulu.');
            return;
        }

        let finalAmount = 0;
        if (selectedTopupAmount === 'custom') {
            const wrap = ensureCustomAmountBox();
            if (wrap && wrap.classList.contains('hidden')) {
                wrap.classList.remove('hidden');
                return;
            }
            const inp = document.getElementById('doku-custom-amount-input');
            finalAmount = Math.round(Number(inp ? inp.value : 0) || 0);
            if (!finalAmount || finalAmount < 10000) {
                showToast('Masukkan nominal bebas minimal Rp 10.000.');
                if (inp) inp.focus();
                return;
            }
        } else {
            finalAmount = Math.round(Number(selectedTopupAmount) || 0);
        }

        const btn = document.getElementById('btn-process-qris');
        const errBox = document.getElementById('qris-error-box');
        const errDetail = document.getElementById('qris-error-detail');

        if (btn) {
            btn.disabled = true;
            btn.textContent = `Membuat tagihan DOKU (Rp ${finalAmount.toLocaleString('id-ID')})...`;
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

            const rawText = await res.text();
            let data = {};
            try {
                data = rawText ? JSON.parse(rawText) : {};
            } catch (e) {
                throw new Error(rawText || `Respons server tidak valid (HTTP ${res.status}).`);
            }

            if (!res.ok || !data.paymentUrl) {
                throw new Error(data.error || 'Gagal membuat sesi pembayaran DOKU.');
            }

            closeTopupModal();
            const popupWin = window.open(data.paymentUrl, '_blank', 'noopener,noreferrer');
            if (!popupWin || popupWin.closed) {
                showToast('Pop-up diblokir browser. Izinkan pop-up lalu coba lagi.');
                return;
            }
            showToast(`Tagihan Rp ${finalAmount.toLocaleString('id-ID')} dibuka di DOKU. Setelah bayar, saldo masuk otomatis!`);
        } catch (err) {
            if (errBox && errDetail) {
                errDetail.textContent = err.message || 'Gagal menghubungi server pembayaran.';
                errBox.classList.remove('hidden');
            }
            showToast('Gagal memproses pembayaran DOKU.');
        } finally {
            if (btn) {
                btn.disabled = false;
                window.selectTopupOption(selectedTopupAmount);
            }
        }
    };

    window.addEventListener('focus', () => {
        if (userState && !userState.isOwner) {
            if (typeof fetchDeviceAccountFromSupabase === 'function') fetchDeviceAccountFromSupabase();
            if (typeof fetchDeviceLockFromCloud === 'function') fetchDeviceLockFromCloud();
        }
    });
})();
