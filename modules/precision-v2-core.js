/* ============================================================================
   PRECISION V2 CORE MODULE (MODULAR UPGRADE)
   - Fix 5-Kolom Mirror (Kolom 6-10 Wajib Mengulang Kolom 1-5)
   - 2 Variasi Paket (Murni Admin vs Gabungan Rumpun 1-31) + Unik Per Akun
   - Admin Panel 2 Slide (Slide 1: Kontrol Akun & Saran | Slide 2: Soal & Sistem)
   - True Cloud Reset/Delete Akun (Firebase + Supabase + Local)
   - Kolom Saran Peserta di Dashboard -> Masuk ke Admin Panel
   ============================================================================ */

(function initPrecisionV2Core() {
    let activeAdminSlide = 1;
    let activePacketVariation = localStorage.getItem('pcat_packet_variation') || 'combined'; // 'admin_only' | 'combined'
    let cloudFeedbacks = [];

    // =========================================================================
    // 1. PERBAIKAN MESIN SOAL: 5 KOLOM MIRROR + UNIK PER AKUN + 2 VARIASI PAKET
    // =========================================================================
    function hashStringToSeed(str) {
        let h = 2166136261 >>> 0;
        for (let i = 0; i < str.length; i++) {
            h ^= str.charCodeAt(i);
            h = Math.imul(h, 16777619);
        }
        return h >>> 0;
    }

    window.setPacketVariationMode = function (mode) {
        activePacketVariation = mode === 'admin_only' ? 'admin_only' : 'combined';
        localStorage.setItem('pcat_packet_variation', activePacketVariation);
        if (typeof showToast === 'function') {
            showToast(activePacketVariation === 'admin_only'
                ? 'Mode Paket: Murni Rumpun Unggahan Admin aktif.'
                : 'Mode Paket: Gabungan Rumpun 1–31 aktif.');
        }
        renderAdminSlide2VariationControl();
    };

    // Timpa buildPacketColumnSets agar PASTI mengulang Kolom 1-5 ke Kolom 6-10
    window.buildPacketColumnSets = function (typeKey, packetId) {
        const accountSig = `${(userState && userState.name) || 'guest'}_${(deviceLock && deviceLock.deviceId) || 'dev'}`;
        const uniqueSeed = (packetId * 9973) ^ hashStringToSeed(`${accountSig}_${typeKey}_${activePacketVariation}`);
        const rng = mulberry32(uniqueSeed >>> 0);

        const shuffleWithRng = (arr) => {
            const copy = [...arr];
            for (let i = copy.length - 1; i > 0; i--) {
                const j = Math.floor(rng() * (i + 1));
                [copy[i], copy[j]] = [copy[j], copy[i]];
            }
            return copy;
        };

        const sets = [];
        const usedClusterIndexes = new Set();

        const pickFiveSymbols = (colIndex) => {
            let effectiveType = typeKey;
            if (typeKey === 'demo') {
                effectiveType = colIndex % 3 === 0 ? 'easy' : colIndex % 3 === 1 ? 'hard' : 'geo3';
            }

            const adminClusters = (customCatalogClusters && Array.isArray(customCatalogClusters[effectiveType]))
                ? customCatalogClusters[effectiveType].filter(c => Array.isArray(c.images) && c.images.length === 5)
                : [];

            // VARIASI 1: Murni Unggahan Admin
            if (activePacketVariation === 'admin_only' && adminClusters.length > 0) {
                const picked = adminClusters[(colIndex + packetId) % adminClusters.length];
                const imgTags = picked.images.map((src, idx) =>
                    `<img src="${src}" alt="Stimulus ${idx + 1}" draggable="false" />`
                );
                return { isSvg: true, items: shuffleWithRng(imgTags) };
            }

            // VARIASI 2: Gabungan Rumpun 1 - 31 (Utuh per rumpun, tidak dicampur acak lintas rumpun)
            if (effectiveType === 'easy') {
                const pool = [...BANK_SOAL_KECERMATAN.mudah];
                const row = pool[(uniqueSeed + colIndex * 3) % pool.length];
                return { isSvg: false, items: shuffleWithRng(row) };
            }

            if (effectiveType === 'hard') {
                const pool = [...BANK_SOAL_KECERMATAN.sulit];
                if (sysSettings.customGlyphs && sysSettings.customGlyphs.length >= 5) {
                    pool.push(sysSettings.customGlyphs.slice(0, 5));
                }
                const row = pool[(uniqueSeed + colIndex * 3) % pool.length];
                return { isSvg: false, items: shuffleWithRng(row) };
            }

            // Gabungkan seluruh rumpun polaDasar (1-31) + rumpun gambar admin jika ada
            const combinedPool = [
                ...(BANK_SOAL_KECERMATAN.polaDasar || []).map(r => ({ isSvg: true, items: r.simbol })),
                ...adminClusters.map(c => ({
                    isSvg: true,
                    items: c.images.map((src, i) => `<img src="${src}" alt="Stimulus ${i + 1}" draggable="false" />`)
                }))
            ];

            let pickIdx = Math.floor(rng() * combinedPool.length);
            let guard = 0;
            while (usedClusterIndexes.has(pickIdx) && guard < combinedPool.length) {
                pickIdx = (pickIdx + 1) % combinedPool.length;
                guard++;
            }
            usedClusterIndexes.add(pickIdx);

            const chosenCluster = combinedPool[pickIdx] || combinedPool[0];
            return { isSvg: true, items: shuffleWithRng(chosenCluster.items) };
        };

        // KOLOM 1 - 5: 5 Rumpun Unik
        for (let c = 0; c < 5; c++) {
            sets.push(pickFiveSymbols(c));
        }

        // KOLOM 6 - 10: WAJIB MENGULANG RUMPUN KOLOM 1 - 5 (Hanya posisi A-E diacak)
        for (let c = 0; c < 5; c++) {
            sets.push({
                isSvg: sets[c].isSvg,
                items: shuffleWithRng(sets[c].items)
            });
        }

        return sets;
    };

    // =========================================================================
    // 2. KOTAK SARAN PESERTA (DASHBOARD -> FIREBASE -> ADMIN PANEL)
    // =========================================================================
    window.submitParticipantFeedback = async function (e) {
        e.preventDefault();
        const inputEl = document.getElementById('participant-feedback-input');
        const message = inputEl ? inputEl.value.trim() : '';
        if (!message) {
            showToast('Silakan tulis saran atau masukan Anda terlebih dahulu.');
            return;
        }

        const payload = {
            id: `FB-${Date.now()}`,
            username: (userState && userState.name) || 'Peserta',
            region: (userState && userState.region) || '-',
            deviceId: (deviceLock && deviceLock.deviceId) || 'LOCAL',
            message,
            createdAt: new Date().toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }),
            ts: Date.now()
        };

        try {
            if (FIREBASE_DB_URL && !FIREBASE_DB_URL.includes('GANTI_')) {
                await fetch(`${FIREBASE_DB_URL}/participant_feedbacks/${payload.id}.json`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
            }
            cloudFeedbacks.unshift(payload);
            if (inputEl) inputEl.value = '';
            showToast('Terima kasih! Saran Anda berhasil dikirim ke Admin.');
        } catch (err) {
            showToast('Gagal mengirim saran. Periksa koneksi internet Anda.');
        }
    };

    window.fetchFeedbacksFromCloud = async function () {
        if (!FIREBASE_DB_URL || FIREBASE_DB_URL.includes('GANTI_')) return;
        try {
            const res = await fetch(`${FIREBASE_DB_URL}/participant_feedbacks.json`);
            if (!res.ok) return;
            const data = await res.json();
            if (data && typeof data === 'object') {
                cloudFeedbacks = Object.values(data).sort((a, b) => (b.ts || 0) - (a.ts || 0));
            } else {
                cloudFeedbacks = [];
            }
            renderAdminFeedbackList();
        } catch (e) {}
    };

    window.deleteFeedbackFromCloud = async function (fbId) {
        try {
            if (FIREBASE_DB_URL && !FIREBASE_DB_URL.includes('GANTI_')) {
                await fetch(`${FIREBASE_DB_URL}/participant_feedbacks/${encodeURIComponent(fbId)}.json`, { method: 'DELETE' });
            }
            cloudFeedbacks = cloudFeedbacks.filter(f => f.id !== fbId);
            renderAdminFeedbackList();
            showToast('Saran berhasil dihapus.');
        } catch (e) {}
    };

    function injectParticipantFeedbackWidget() {
        const body = document.getElementById('dashboard-dynamic-body');
        if (!body || !userState) return;
        if (activeDashTab !== 'overview' && activeDashTab !== 'profil') return;
        if (document.getElementById('pcat-feedback-widget')) return;

        const widget = document.createElement('section');
        widget.id = 'pcat-feedback-widget';
        widget.className = 'pro-card p-5 space-y-3 fade-in';
        widget.innerHTML = `
            <div class="flex items-center justify-between gap-2">
                <div>
                    <span class="text-[10px] font-mono-code font-bold uppercase text-[#B45309]">KOTAK SARAN &amp; MASUKAN</span>
                    <h3 class="font-heading font-bold text-sm sm:text-base text-[#1F1A17]">Punya Saran Fitur atau Kendala Soal?</h3>
                </div>
                <span class="text-[11px] text-[#6E655D]">Langsung diterima Admin</span>
            </div>
            <form onsubmit="submitParticipantFeedback(event)" class="flex flex-col sm:flex-row gap-2.5">
                <input type="text" id="participant-feedback-input" required maxlength="300" placeholder="Tulis saran, masukan, atau laporan kendala Anda di sini..." class="flex-1 px-4 py-2.5 rounded-xl bg-[#FAF8F4] border border-[#D6CCBE] text-xs sm:text-sm text-[#1F1A17] focus:bg-white focus:border-[#B45309] focus:outline-none">
                <button type="submit" class="btn-amber px-5 py-2.5 rounded-xl text-xs font-heading font-bold shrink-0 cursor-pointer">
                    Kirim Saran
                </button>
            </form>
        `;
        body.appendChild(widget);
    }

    // =========================================================================
    // 3. KONTROL AKUN PERMANEN (RESET SALDO, RESET NILAI, HAPUS AKUN CLOUD)
    // =========================================================================
   // =========================================================================
    // 3. KONTROL AKUN PERMANEN (RESET SALDO 0, RESET NILAI, HAPUS AKUN & RANKING)
    // =========================================================================
    window.adminResetAccountBalance = async function (targetName, devId) {
        if (!confirm(`Reset saldo akun "${targetName}" menjadi Rp 0?`)) return;
        const cleanTarget = String(targetName || '').trim();
        try {
            // 1. Update langsung ke Supabase (lewati batas min Rp 1.000)
            if (SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY) {
                await fetch(`${SUPABASE_URL}/rest/v1/device_accounts?username=ilike.${encodeURIComponent(cleanTarget)}`, {
                    method: 'PATCH',
                    headers: getSupabaseHeaders({ 'Prefer': 'return=minimal' }),
                    body: JSON.stringify({ balance: 0, updated_at: new Date().toISOString() })
                });
            }

            // 2. Update langsung ke Firebase device_locks
            if (FIREBASE_DB_URL && !FIREBASE_DB_URL.includes('GANTI_')) {
                if (devId && devId !== 'DEV-LOCAL') {
                    await fetch(`${FIREBASE_DB_URL}/device_locks/${encodeURIComponent(devId)}.json`, {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ boundBalance: 0, updatedAt: Date.now() })
                    });
                }
            }

            // 3. Update lokal jika perangkat yang sama
            if (deviceLock && (deviceLock.deviceId === devId || String(deviceLock.boundUsername || '').toLowerCase() === cleanTarget.toLowerCase())) {
                deviceLock.boundBalance = 0;
                localStorage.setItem(STORAGE_KEY_DEVICE, JSON.stringify(deviceLock));
                if (userState && !userState.isOwner) {
                    userState.balance = 0;
                    localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(userState));
                    updateDashboardUI();
                }
            }

            participantLogs = participantLogs.map(p =>
                String(p.name || '').toLowerCase() === cleanTarget.toLowerCase() ? { ...p, balance: 0 } : p
            );
            saveLogs();
            renderAdminDashboard();
            showToast(`Saldo "${cleanTarget}" berhasil dikosongkan ke Rp 0 (Cloud & Lokal).`);
        } catch (e) {
            showToast('Gagal mengosongkan saldo di cloud.');
        }
    };

    window.adminResetAccountScores = async function (targetName, devId) {
        if (!confirm(`Reset nilai rata-rata & ranking akun "${targetName}"?`)) return;
        try {
            if (SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY) {
                await fetch(`${SUPABASE_URL}/rest/v1/leaderboard_scores?username=ilike.${encodeURIComponent(targetName)}`, {
                    method: 'DELETE',
                    headers: getSupabaseHeaders()
                });
            }
            const safeKey = encodeURIComponent(`${devId}_${targetName.toLowerCase().replace(/[^a-z0-9_-]/g, '_')}`);
            if (FIREBASE_DB_URL && !FIREBASE_DB_URL.includes('GANTI_')) {
                await fetch(`${FIREBASE_DB_URL}/participant_logs/${safeKey}.json`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ score80: 0, avgRt: 0, status: 'Nilai Direset Admin', updatedAt: Date.now() })
                });
            }
            if (deviceLock && deviceLock.deviceId === devId) {
                deviceLock.testHistory = [];
                deviceLock.lastEvaluation = null;
                localStorage.setItem(STORAGE_KEY_DEVICE, JSON.stringify(deviceLock));
            }
            participantLogs = participantLogs.map(p =>
                (p.name.toLowerCase() === targetName.toLowerCase() && (p.deviceId || '') === devId)
                    ? { ...p, score80: 0, avgRt: 0, status: 'Nilai Direset Admin' }
                    : p
            );
            saveLogs();
            globalSupabaseLeaderboard = globalSupabaseLeaderboard.filter(r => String(r.name || '').toLowerCase() !== targetName.toLowerCase());
            await fetchLeaderboardFromSupabase();
            renderAdminDashboard();
            if (userState) updateDashboardUI();
            showToast(`Nilai & ranking "${targetName}" berhasil direset.`);
        } catch (e) {
            showToast('Gagal mereset nilai di cloud.');
        }
    };

    window.adminDeleteAccountPermanently = async function (targetName, devId) {
        if (!confirm(`HAPUS PERMANEN akun "${targetName}" (${devId}) dari Cloud, Ranking, dan Browser?`)) return;
        try {
            const safeKey = encodeURIComponent(`${devId}_${targetName.toLowerCase().replace(/[^a-z0-9_-]/g, '_')}`);
            if (FIREBASE_DB_URL && !FIREBASE_DB_URL.includes('GANTI_')) {
                await Promise.all([
                    fetch(`${FIREBASE_DB_URL}/participant_logs/${safeKey}.json`, { method: 'DELETE' }),
                    fetch(`${FIREBASE_DB_URL}/device_locks/${encodeURIComponent(devId)}.json`, { method: 'DELETE' })
                ]);
            }
            if (SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY) {
                await Promise.all([
                    fetch(`${SUPABASE_URL}/rest/v1/device_accounts?device_id=eq.${encodeURIComponent(devId)}`, {
                        method: 'DELETE',
                        headers: getSupabaseHeaders()
                    }),
                    fetch(`${SUPABASE_URL}/rest/v1/leaderboard_scores?device_id=eq.${encodeURIComponent(devId)}`, {
                        method: 'DELETE',
                        headers: getSupabaseHeaders()
                    })
                ]);
            }

            // Hapus dari memori lokal & ranking
            participantLogs = participantLogs.filter(p => !(p.name.toLowerCase() === targetName.toLowerCase() && (p.deviceId || 'DEV-LOCAL') === devId));
            globalSupabaseLeaderboard = globalSupabaseLeaderboard.filter(r => String(r.name || '').toLowerCase() !== targetName.toLowerCase());
            saveLogs();

            // PENTING: Jika yang dihapus adalah akun trial di perangkat Anda sendiri, bersihkan kunci perangkat lokal!
            if (deviceLock && deviceLock.deviceId === devId) {
                deviceLock.boundUsername = null;
                deviceLock.boundRegion = null;
                deviceLock.boundTarget = null;
                deviceLock.boundBalance = 0;
                deviceLock.testHistory = [];
                deviceLock.lastEvaluation = null;
                localStorage.setItem(STORAGE_KEY_DEVICE, JSON.stringify(deviceLock));
            }

            await fetchLeaderboardFromSupabase();
            renderAdminDashboard();
            if (userState) updateDashboardUI();
            showToast(`Akun "${targetName}" dihapus permanen dari Cloud, Ranking & Lokal.`);
        } catch (e) {
            showToast('Terjadi kendala saat menghapus akun dari cloud.');
        }
    };

    // Reset SEMUA Log Login + Kosongkan Papan Ranking (Firebase + Supabase + Lokal)
    window.clearParticipantLogs = async function () {
        if (!confirm('Hapus SEMUA log aktivitas login & kosongkan seluruh papan ranking (Cloud + Lokal)?')) return;
        try {
            if (FIREBASE_DB_URL && !FIREBASE_DB_URL.includes('GANTI_')) {
                await fetch(`${FIREBASE_DB_URL}/participant_logs.json`, { method: 'DELETE' });
            }
            if (SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY) {
                await fetch(`${SUPABASE_URL}/rest/v1/leaderboard_scores?score_80=gte.0`, {
                    method: 'DELETE',
                    headers: getSupabaseHeaders()
                });
            }
            participantLogs = [];
            globalSupabaseLeaderboard = [];
            if (deviceLock) {
                deviceLock.testHistory = [];
                deviceLock.lastEvaluation = null;
                localStorage.setItem(STORAGE_KEY_DEVICE, JSON.stringify(deviceLock));
            }
            saveLogs();
            renderAdminDashboard();
            if (userState) updateDashboardUI();
            showToast('Semua log login & papan ranking berhasil dikosongkan permanen!');
        } catch (e) {
            showToast('Gagal mengosongkan data di cloud.');
        }
    };

    // =========================================================================
    // 4. ADMIN PANEL 2 SLIDE (SLIDE 1: AKUN & SARAN | SLIDE 2: SOAL & SISTEM)
    // =========================================================================
    window.switchAdminSlide = function (slideNum) {
        activeAdminSlide = slideNum;
        const container = document.getElementById('admin-dashboard-content');
        if (!container) return;

        // Ambil blok-blok asli (abaikan nav bar slide kita sendiri)
        const blocks = Array.from(container.children).filter(el => el.id !== 'adm-slide-nav-bar');

        // Mapping blok asli di index.html:
        // 0: Stats, 1: Wallet, 2: Maintenance, 3: Upload Soal, 4: Video Global, 5: Parameter, 6: Log Aktivitas
        // Tambahan kita: #adm-feedback-box (Slide 1), #adm-variation-box (Slide 2)
        blocks.forEach((el, idx) => {
            let belongToSlide = 1;
            if (el.id === 'adm-feedback-box') belongToSlide = 1;
            else if (el.id === 'adm-variation-box') belongToSlide = 2;
            else if (idx >= 2 && idx <= 5) belongToSlide = 2;
            else belongToSlide = 1;

            if (belongToSlide === activeAdminSlide) {
                el.classList.remove('hidden');
            } else {
                el.classList.add('hidden');
            }
        });

        document.querySelectorAll('.adm-slide-tab-btn').forEach(btn => {
            const isAct = Number(btn.getAttribute('data-slide')) === activeAdminSlide;
            btn.className = isAct
                ? 'adm-slide-tab-btn flex-1 py-2.5 px-4 rounded-xl bg-[#1E1916] text-[#FDE68A] font-heading font-bold text-xs shadow-sm cursor-pointer transition'
                : 'adm-slide-tab-btn flex-1 py-2.5 px-4 rounded-xl bg-[#FAF8F4] hover:bg-[#FEF3C7]/60 text-[#6E655D] font-heading font-semibold text-xs border border-[#EAE4DA] cursor-pointer transition';
        });
    };

    function ensureAdminEnhancements() {
        const container = document.getElementById('admin-dashboard-content');
        if (!container) return;

        // 1. Tambah Navigasi 2 Slide di paling atas
        if (!document.getElementById('adm-slide-nav-bar')) {
            const nav = document.createElement('div');
            nav.id = 'adm-slide-nav-bar';
            nav.className = 'flex items-center gap-2 p-1.5 rounded-2xl bg-[#FAF8F4] border border-[#EAE4DA]';
            nav.innerHTML = `
                <button type="button" data-slide="1" onclick="switchAdminSlide(1)" class="adm-slide-tab-btn">
                    Slide 1: Kontrol Akun, Saldo &amp; Saran Peserta
                </button>
                <button type="button" data-slide="2" onclick="switchAdminSlide(2)" class="adm-slide-tab-btn">
                    Slide 2: Bank Soal, Variasi Paket &amp; Sistem
                </button>
            `;
            container.prepend(nav);
        }

        // 2. Tambah Kotak Saran Masuk di Slide 1
        if (!document.getElementById('adm-feedback-box')) {
            const fbBox = document.createElement('div');
            fbBox.id = 'adm-feedback-box';
            fbBox.className = 'p-5 rounded-2xl bg-[#FAF8F4] border border-[#EAE4DA] space-y-3';
            fbBox.innerHTML = `
                <div class="flex items-center justify-between">
                    <div>
                        <span class="text-[10px] font-mono-code font-bold uppercase text-[#B45309]">MASUKAN PESERTA</span>
                        <h4 class="font-heading font-bold text-sm text-[#1F1A17]">Kotak Saran Masuk</h4>
                    </div>
                    <button type="button" onclick="fetchFeedbacksFromCloud()" class="text-xs font-bold text-[#0F766E] hover:underline cursor-pointer">Refresh Saran</button>
                </div>
                <div id="adm-feedback-list" class="space-y-2 max-h-[220px] overflow-y-auto pr-1"></div>
            `;
            container.appendChild(fbBox);
        }

        // 3. Tambah Pengaturan Variasi Paket Soal di Slide 2
        if (!document.getElementById('adm-variation-box')) {
            const varBox = document.createElement('div');
            varBox.id = 'adm-variation-box';
            varBox.className = 'p-5 rounded-2xl bg-white border-2 border-[#B45309]/35 space-y-3';
            varBox.innerHTML = `
                <div>
                    <span class="text-[10px] font-mono-code font-bold uppercase text-[#B45309]">MESIN PAKET SOAL (5 KOLOM MIRROR)</span>
                    <h4 class="font-heading font-bold text-sm text-[#1F1A17]">Pilih Variasi Sumber Rumpun Soal</h4>
                    <p class="text-[11.5px] text-[#6E655D]">Kolom 6–10 otomatis mengulang rumpun Kolom 1–5. Tiap akun menerima urutan paket unik.</p>
                </div>
                <div id="adm-variation-buttons" class="grid grid-cols-1 sm:grid-cols-2 gap-2.5"></div>
            `;
            container.appendChild(varBox);
        }

        renderAdminSlide2VariationControl();
        renderAdminFeedbackList();
        switchAdminSlide(activeAdminSlide);
    }

    function renderAdminSlide2VariationControl() {
        const box = document.getElementById('adm-variation-buttons');
        if (!box) return;
        box.innerHTML = `
            <button type="button" onclick="setPacketVariationMode('admin_only')" class="p-3 rounded-xl text-left border-2 transition cursor-pointer ${
                activePacketVariation === 'admin_only' ? 'border-[#B45309] bg-[#FEF3C7]/60' : 'border-[#EAE4DA] bg-[#FAF8F4]'
            }">
                <div class="font-heading font-bold text-xs text-[#1F1A17]">Variasi 1: Murni Unggahan Admin</div>
                <div class="text-[11px] text-[#6E655D] mt-0.5">Hanya memakai rumpun gambar yang diunggah di Admin.</div>
            </button>
            <button type="button" onclick="setPacketVariationMode('combined')" class="p-3 rounded-xl text-left border-2 transition cursor-pointer ${
                activePacketVariation === 'combined' ? 'border-[#B45309] bg-[#FEF3C7]/60' : 'border-[#EAE4DA] bg-[#FAF8F4]'
            }">
                <div class="font-heading font-bold text-xs text-[#1F1A17]">Variasi 2: Gabungan Rumpun 1–31</div>
                <div class="text-[11px] text-[#6E655D] mt-0.5">Mengambil dari seluruh rumpun 1–31 + unggahan Admin.</div>
            </button>
        `;
    }

    function renderAdminFeedbackList() {
        const listEl = document.getElementById('adm-feedback-list');
        if (!listEl) return;
        if (cloudFeedbacks.length === 0) {
            listEl.innerHTML = `<div class="p-4 rounded-xl bg-white border border-dashed border-[#D6CCBE] text-center text-xs text-[#6E655D]">Belum ada saran masuk dari peserta.</div>`;
            return;
        }
        listEl.innerHTML = cloudFeedbacks.map(fb => `
            <div class="p-3 rounded-xl bg-white border border-[#EAE4DA] flex items-start justify-between gap-3">
                <div class="space-y-1 min-w-0">
                    <div class="flex items-center gap-2 text-[11px]">
                        <strong class="text-[#1F1A17]">${fb.username}</strong>
                        <span class="text-[#6E655D]">(${fb.region})</span>
                        <span class="font-mono-code text-[10px] text-[#B45309]">${fb.createdAt || ''}</span>
                    </div>
                    <p class="text-xs text-[#1F1A17] leading-relaxed">${fb.message}</p>
                </div>
                <button type="button" onclick="deleteFeedbackFromCloud('${fb.id}')" class="text-[11px] text-red-600 hover:underline shrink-0 cursor-pointer">Hapus</button>
            </div>
        `).join('');
    }

    // =========================================================================
    // 5. HOOK KE FUNGSI BAWAAN (TANPA MERUSAK INDEX.HTML)
    // =========================================================================
    const _origRenderDashboardTab = window.renderDashboardTabContent;
    if (typeof _origRenderDashboardTab === 'function') {
        window.renderDashboardTabContent = function () {
            _origRenderDashboardTab();
            injectParticipantFeedbackWidget();
        };
    }

    const _origRenderAdminDashboard = window.renderAdminDashboard;
    if (typeof _origRenderAdminDashboard === 'function') {
        window.renderAdminDashboard = function () {
            _origRenderAdminDashboard();
            ensureAdminEnhancements();

            // Upgrade tabel log di Admin agar punya tombol Kontrol Akun (Reset Saldo, Reset Nilai, Hapus)
            const tbody = document.getElementById('admin-logs-tbody');
            if (tbody && Array.isArray(participantLogs) && participantLogs.length > 0) {
                tbody.innerHTML = participantLogs.map(p => {
                    const safeName = String(p.name || '').replace(/'/g, "\\'");
                    const safeDev = String(p.deviceId || 'DEV-LOCAL').replace(/'/g, "\\'");
                    return `
                        <tr>
                            <td class="py-2.5 px-3">
                                <div class="font-semibold text-[#1F1A17]">${p.name} ${p.isOwner ? '<span class="text-[10px] text-amber-700 font-bold">[VIP]</span>' : ''}</div>
                                <div class="text-[10px] font-mono-code text-[#6E655D]">${p.deviceId || 'DEV-LOCAL'}</div>
                            </td>
                            <td class="py-2.5 px-3 text-[#6E655D]">${p.region || '-'}</td>
                            <td class="py-2.5 px-3 font-mono-code">
                                <div>${p.status || '-'}</div>
                                <div class="text-[10px] text-[#6E655D]">Paket: ${p.lastPacket || '-'}</div>
                            </td>
                            <td class="py-2.5 px-3 text-right font-bold text-[#B45309]">${p.score80 > 0 ? p.score80 + ' / 80' : '-'}</td>
                            <td class="py-2.5 px-3 text-right">
                                <div class="flex flex-wrap justify-end gap-1">
                                    <button type="button" onclick="adminResetAccountBalance('${safeName}', '${safeDev}')" class="px-2 py-1 rounded bg-amber-50 hover:bg-amber-100 text-amber-800 text-[10px] font-bold cursor-pointer" title="Reset Saldo ke Rp 0">0 Saldo</button>
                                    <button type="button" onclick="adminResetAccountScores('${safeName}', '${safeDev}')" class="px-2 py-1 rounded bg-teal-50 hover:bg-teal-100 text-teal-800 text-[10px] font-bold cursor-pointer" title="Reset Nilai & Riwayat">Reset Nilai</button>
                                    <button type="button" onclick="adminDeleteAccountPermanently('${safeName}', '${safeDev}')" class="px-2 py-1 rounded bg-red-50 hover:bg-red-100 text-red-700 text-[10px] font-bold cursor-pointer" title="Hapus Akun Permanen">Hapus</button>
                                </div>
                            </td>
                        </tr>
                    `;
                }).join('');
            }
        };
    }

    // Muat saran dari cloud saat awal aplikasi jalan
    fetchFeedbacksFromCloud();
})();
