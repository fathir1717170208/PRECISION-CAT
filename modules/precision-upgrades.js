/**
 * =============================================================================
 * PRECISION CAT — MODUL UPGRADE TERPADU (STANDALONE / NON-DESTRUKTIF)
 * File: modules/precision-upgrades.js
 *
 * Cara Pasang di index.html (cukup sisipkan 1 baris sebelum </body>):
 *   <script src="modules/precision-upgrades.js"></script>
 *
 * 4 Sistem Terintegrasi:
 *   1. PreExamTutorial     : Halaman Tutorial & Pemanasan 20 Detik per tipe paket
 *   2. CrossDeviceSync     : Auto-Login permanen & Sinkron Lintas Device (HP <-> Laptop)
 *   3. AdminAccountsManager: Info Akun & Rata-rata Ringkas di kartu Isi/Atur Saldo Admin
 *   4. QuestionEngine      : Anti-Repeat >= 95% antar sesi & Full Pool semua rumpun soal
 * =============================================================================
 */
(function () {
    'use strict';

    if (window.__PCAT_UPGRADES_INSTALLED__) return;
    window.__PCAT_UPGRADES_INSTALLED__ = true;

    const STORAGE_KEY_AUTOLOGIN = 'pcat_autologin_session_v2';
    const STORAGE_KEY_DECK = 'pcat_question_deck_state_v2';

    /* =========================================================================
       UTILITAS UMUM
       ========================================================================= */
    function safeNotify(msg) {
        if (typeof window.showToast === 'function') {
            window.showToast(msg);
        } else {
            console.log('[Precision Upgrade]', msg);
        }
    }

    function escapeHtml(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function normalizeUserKey(username) {
        return String(username || '')
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9_-]/g, '_');
    }

    function cryptoRandomFloat() {
        try {
            if (window.crypto && window.crypto.getRandomValues) {
                const arr = new Uint32Array(1);
                window.crypto.getRandomValues(arr);
                return arr[0] / 4294967296;
            }
        } catch (e) {}
        return Math.random();
    }

    function shuffleFisherYates(list) {
        const arr = [...list];
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(cryptoRandomFloat() * (i + 1));
            [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        return arr;
    }

    /* =========================================================================
       FITUR 1: HALAMAN TUTORIAL & PEMANASAN 20 DETIK SEBELUM MEMULAI TES
       ========================================================================= */
    const PreExamTutorial = {
        timerId: null,
        secondsLeft: 20,
        pendingTypeKey: null,
        pendingCallback: null,
        warmupMissingIdx: 0,
        warmupAnswered: false,
        keydownHandler: null,

        getPackageGuide(typeKey) {
            const guides = {
                demo: {
                    badge: 'TUTORIAL PAKET DEMO • KOMBINASI',
                    title: 'Simulasi Pengenalan CAT (10 Kolom × 50 Soal)',
                    durationNote: 'Kombinasi Karakter Kembar, Simbol Sulit, dan Multi-Pola Geometris.',
                    steps: [
                        'Perhatikan <strong>5 kunci acuan (A–E)</strong> di baris atas setiap kolom.',
                        'Pada area soal akan muncul <strong>4 item acak</strong> — temukan <strong>1 huruf (A–E) yang HILANG</strong>.',
                        'Gunakan tombol layar atau keyboard <strong>A, B, C, D, E</strong> untuk kecepatan respon maksimal.'
                    ],
                    tip: 'Fokus pada ritme stabil sejak Kolom 1 hingga Kolom 10. Jangan panik saat simbol berubah tiap kolom.'
                },
                easy: {
                    badge: 'TUTORIAL LEVEL 1 • SIMBOL & KARAKTER KEMBAR',
                    title: 'Strategi Karakter Alfanumerik Kembar Visual',
                    durationNote: 'Menguji kecepatan pembedaan karakter mirip (seperti I/l/1, 0/O/Q, b/d/p/q).',
                    steps: [
                        'Kelompokkan acuan menjadi <strong>blok A–B–C</strong> dan <strong>blok D–E</strong> (teknik <em>chunking</em>).',
                        'Cari ciri pembeda terkecil (ekor huruf, lengkungan, atau garis datar) agar tidak tertipu kemiripan bentuk.',
                        'Tekan tombol <strong>A–E</strong> segera setelah 1 karakter hilang terdeteksi.'
                    ],
                    tip: 'Jaga akurasi ≥ 94% di 3 kolom awal sebelum menaikkan kecepatan jari di kolom berikutnya.'
                },
                hard: {
                    badge: 'TUTORIAL LEVEL 2 • SIMBOL SULIT & GLIF',
                    title: 'Strategi Pemindaian Glif & Operator Padat',
                    durationNote: 'Menguji ketahanan fokus pada simbol Yunani, operator matematika, dan glif rapat.',
                    steps: [
                        'Beri <strong>nama panggilan singkat</strong> dalam hati untuk tiap simbol (misal: "trisula", "cincin", "silang").',
                        'Pindai 4 simbol yang muncul secara cepat lalu cocokkan dengan 5 daftar acuan A–E.',
                        'Saat pergantian kolom, pejamkan mata 1 detik untuk me-reset fokus visual.'
                    ],
                    tip: 'Jangan terjebak menatap 1 simbol terlalu lama; scan cepat seluruh 4 kotak secara menyeluruh.'
                },
                geo3: {
                    badge: 'TUTORIAL LEVEL 3 • MULTI-POLA KOMPLEKS',
                    title: 'Strategi Rotasi Mental & Pencerminan Optik',
                    durationNote: 'Gambar stimulus akan diputar (0°/90°/180°/270°) dan dicerminkan secara acak.',
                    steps: [
                        'Hafalkan <strong>elemen inti pusat</strong> atau <strong>tekstur khas</strong> tiap gambar (bukan arah atas/bawahnya).',
                        'Abaikan posisi putaran/cermin — cari ciri struktural yang tetap sama meski gambar diputar.',
                        'Segera pilih huruf <strong>A–E</strong> untuk pola yang tidak hadir di 4 kotak soal.'
                    ],
                    tip: 'Level 3 mengandalkan pengenalan struktur inti. Latih 1 soal pemanasan di sebelah kanan sebelum timer habis!'
                }
            };
            return guides[typeKey] || guides.demo;
        },

        ensureModalDOM() {
            if (document.getElementById('pcat-tutorial-modal')) return;

            const modal = document.createElement('div');
            modal.id = 'pcat-tutorial-modal';
            modal.className = 'hidden fixed inset-0 z-[85] bg-[#1E1916]/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto';
            modal.innerHTML = `
                <div class="bg-white border-2 border-[#B45309]/45 rounded-3xl max-w-4xl w-full shadow-2xl overflow-hidden fade-in my-auto">
                    <!-- Header Tutorial & Countdown 20 Detik -->
                    <div class="bg-[#1E1916] text-white px-5 sm:px-7 py-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/10">
                        <div class="min-w-0">
                            <span id="pcat-tut-badge" class="inline-block text-[10px] font-mono-code font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#B45309]/40 text-[#FDE68A] border border-[#F59E0B]/40">
                                TUTORIAL PRA-UJIAN
                            </span>
                            <h3 id="pcat-tut-title" class="font-heading font-extrabold text-base sm:text-lg text-white mt-1 truncate">
                                Persiapan &amp; Pemanasan Sesi CAT
                            </h3>
                        </div>
                        <div class="flex items-center gap-3 shrink-0">
                            <div class="text-right">
                                <div class="text-[9.5px] font-mono-code uppercase text-stone-400 leading-none">Mulai Otomatis Dalam</div>
                                <div id="pcat-tut-timer" class="font-mono-code font-extrabold text-2xl sm:text-3xl text-[#FBBF24] leading-tight">20s</div>
                            </div>
                        </div>
                    </div>

                    <!-- Progress Bar 20 Detik -->
                    <div class="w-full h-1.5 bg-[#EAE4DA]">
                        <div id="pcat-tut-progress" class="h-full bg-gradient-to-r from-[#B45309] to-[#F59E0B] transition-all duration-1000 ease-linear" style="width: 100%;"></div>
                    </div>

                    <!-- Isi Utama: Panduan Kiri + Pemanasan Interaktif Kanan -->
                    <div class="p-5 sm:p-7 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                        <div class="lg:col-span-6 space-y-4">
                            <p id="pcat-tut-note" class="text-xs sm:text-sm text-[#6E655D] leading-relaxed"></p>

                            <div class="space-y-2.5">
                                <div class="text-[11px] font-mono-code font-bold uppercase tracking-wider text-[#B45309]">
                                    Langkah Cepat Mengerjakan Paket Ini:
                                </div>
                                <ol id="pcat-tut-steps" class="space-y-2 text-xs sm:text-sm text-[#1F1A17]"></ol>
                            </div>

                            <div class="p-3.5 rounded-2xl bg-[#FEF3C7]/60 border border-[#FDE68A] text-xs text-[#92400E] leading-relaxed">
                                <strong class="font-heading">Tips Sains Fokus:</strong>
                                <span id="pcat-tut-tip"></span>
                            </div>
                        </div>

                        <!-- Area Pemanasan 1 Soal Interaktif (Tidak Memengaruhi Skor) -->
                        <div class="lg:col-span-6 p-4 rounded-2xl bg-[#FAF8F4] border border-[#EAE4DA] space-y-3.5">
                            <div class="flex items-center justify-between gap-2">
                                <span class="text-[10.5px] font-mono-code font-bold uppercase text-[#0F766E]">
                                    LATIHAN PEMANASAN (TANPA SKOR)
                                </span>
                                <button type="button" id="pcat-tut-refresh-btn" class="text-[11px] font-heading font-bold text-[#B45309] hover:underline cursor-pointer">
                                    ↻ Acak Contoh
                                </button>
                            </div>

                            <!-- 5 Kunci Acuan A - E -->
                            <div id="pcat-tut-ref-grid" class="grid grid-cols-5 gap-1.5 sm:gap-2"></div>

                            <!-- 4 Stimulus Soal -->
                            <div class="pt-2 border-t border-dashed border-[#D6CCBE] space-y-2">
                                <div class="text-center text-[11px] font-semibold text-[#6E655D]">
                                    Coba klik huruf (A–E) yang <strong class="text-[#1F1A17] underline">HILANG</strong> di bawah:
                                </div>
                                <div id="pcat-tut-stim-grid" class="grid grid-cols-4 gap-2 max-w-[280px] mx-auto"></div>
                            </div>

                            <!-- 5 Tombol Opsi Latihan -->
                            <div id="pcat-tut-options" class="grid grid-cols-5 gap-1.5">
                                ${['A', 'B', 'C', 'D', 'E'].map((lbl, idx) => `
                                    <button type="button" data-tut-opt="${idx}" class="pcat-tut-opt-btn py-2 rounded-xl bg-white hover:bg-[#FEF3C7] border-2 border-[#D6CCBE] hover:border-[#B45309] font-heading font-extrabold text-sm text-[#1F1A17] transition cursor-pointer">
                                        ${lbl}
                                    </button>
                                `).join('')}
                            </div>

                            <div id="pcat-tut-feedback" class="text-center text-xs font-semibold text-[#6E655D] min-h-[18px]">
                                Silakan coba 1 klik pemanasan sebelum tes dimulai.
                            </div>
                        </div>
                    </div>

                    <!-- Footer Aksi -->
                    <div class="px-5 sm:px-7 py-4 bg-[#FAF8F4] border-t border-[#EAE4DA] flex flex-wrap items-center justify-between gap-3">
                        <button type="button" id="pcat-tut-cancel-btn" class="px-4 py-2.5 rounded-xl border border-[#D6CCBE] bg-white hover:bg-stone-100 text-xs font-heading font-bold text-[#6E655D] transition cursor-pointer">
                            Batal (Kuota Aman)
                        </button>
                        <button type="button" id="pcat-tut-start-now-btn" class="btn-amber px-6 py-2.5 rounded-xl text-xs sm:text-sm font-heading font-extrabold shadow-md cursor-pointer">
                            Saya Siap, Mulai Tes Sekarang →
                        </button>
                    </div>
                </div>
            `;
            document.body.appendChild(modal);

            document.getElementById('pcat-tut-cancel-btn').addEventListener('click', () => this.cancel());
            document.getElementById('pcat-tut-start-now-btn').addEventListener('click', () => this.proceedNow());
            document.getElementById('pcat-tut-refresh-btn').addEventListener('click', () => {
                if (this.pendingTypeKey) this.renderWarmupQuestion(this.pendingTypeKey);
            });

            modal.querySelectorAll('.pcat-tut-opt-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    const idx = Number(btn.getAttribute('data-tut-opt'));
                    this.handleWarmupAnswer(idx);
                });
            });
        },

        renderWarmupQuestion(typeKey) {
            const refGrid = document.getElementById('pcat-tut-ref-grid');
            const stimGrid = document.getElementById('pcat-tut-stim-grid');
            const fb = document.getElementById('pcat-tut-feedback');
            if (!refGrid || !stimGrid) return;

            this.warmupAnswered = false;
            if (fb) {
                fb.className = 'text-center text-xs font-semibold text-[#6E655D] min-h-[18px]';
                fb.textContent = 'Pilih huruf A–E yang hilang (bisa pakai keyboard A–E).';
            }

            let colSet = null;
            try {
                const seed = Math.floor(cryptoRandomFloat() * 9000) + 100;
                const sets = QuestionEngine.buildVariedColumnSets(typeKey, seed, { previewOnly: true });
                if (Array.isArray(sets) && sets.length > 0) {
                    colSet = sets[0];
                }
            } catch (e) {}

            if (!colSet) {
                colSet = { isSvg: false, items: ['I', 'l', '1', '|', '!'] };
            }

            const labels = ['A', 'B', 'C', 'D', 'E'];
            refGrid.innerHTML = colSet.items.map((item, idx) => `
                <div class="flex flex-col items-center">
                    <div class="w-11 h-11 sm:w-12 sm:h-12 ${colSet.isSvg ? 'svg-geo-box' : 'bg-white border-2 border-[#1E1916] rounded-xl flex items-center justify-center font-mono-code text-lg sm:text-xl font-bold text-[#1F1A17]'}">
                        ${item}
                    </div>
                    <span class="mt-1 w-5 h-4 rounded bg-[#1E1916] text-white font-heading font-bold text-[10px] flex items-center justify-center">${labels[idx]}</span>
                </div>
            `).join('');

            const missingIdx = Math.floor(cryptoRandomFloat() * 5);
            this.warmupMissingIdx = missingIdx;
            const shownIndices = shuffleFisherYates([0, 1, 2, 3, 4].filter(i => i !== missingIdx));
            const angles = [0, 90, 180, 270];

            stimGrid.innerHTML = shownIndices.map(idx => {
                const deg = angles[Math.floor(cryptoRandomFloat() * angles.length)];
                const mirror = cryptoRandomFloat() > 0.5 ? 'scaleX(-1)' : 'scaleX(1)';
                const tf = colSet.isSvg
                    ? `transform: rotate(${deg}deg) ${mirror};`
                    : `transform: rotate(${cryptoRandomFloat() > 0.6 ? (cryptoRandomFloat() > 0.5 ? 10 : -10) : 0}deg);`;
                return `
                    <div class="aspect-square ${colSet.isSvg ? 'svg-geo-box' : 'bg-white border-2 border-[#D6CCBE] rounded-xl flex items-center justify-center font-mono-code text-lg sm:text-xl font-bold text-[#1F1A17]'}">
                        <div class="w-full h-full flex items-center justify-center" style="${tf}">
                            ${colSet.items[idx]}
                        </div>
                    </div>
                `;
            }).join('');
        },

        handleWarmupAnswer(chosenIdx) {
            const labels = ['A', 'B', 'C', 'D', 'E'];
            const fb = document.getElementById('pcat-tut-feedback');
            if (!fb) return;

            if (chosenIdx === this.warmupMissingIdx) {
                fb.className = 'text-center text-xs font-bold text-emerald-700 min-h-[18px]';
                fb.textContent = `✓ Tepat! Huruf yang hilang adalah ${labels[this.warmupMissingIdx]}. Pemanasan siap!`;
                setTimeout(() => {
                    if (this.pendingTypeKey && this.timerId) {
                        this.renderWarmupQuestion(this.pendingTypeKey);
                    }
                }, 850);
            } else {
                fb.className = 'text-center text-xs font-bold text-[#B45309] min-h-[18px]';
                fb.textContent = `Belum tepat (${labels[chosenIdx]}). Yang hilang adalah ${labels[this.warmupMissingIdx]} — coba lagi!`;
            }
        },

        open(typeKey, onProceed) {
            this.ensureModalDOM();
            this.cleanupTimerAndKeys();

            this.pendingTypeKey = typeKey;
            this.pendingCallback = onProceed;
            this.secondsLeft = 20;

            const guide = this.getPackageGuide(typeKey);
            document.getElementById('pcat-tut-badge').textContent = guide.badge;
            document.getElementById('pcat-tut-title').textContent = guide.title;
            document.getElementById('pcat-tut-note').textContent = guide.durationNote;
            document.getElementById('pcat-tut-tip').textContent = guide.tip;
            document.getElementById('pcat-tut-steps').innerHTML = guide.steps.map((st, idx) => `
                <li class="flex items-start gap-2.5">
                    <span class="w-5 h-5 rounded-full bg-[#1E1916] text-[#FDE68A] font-mono-code font-bold text-[10.5px] flex items-center justify-center shrink-0 mt-0.5">${idx + 1}</span>
                    <span class="leading-relaxed">${st}</span>
                </li>
            `).join('');

            this.renderWarmupQuestion(typeKey);
            this.updateTimerUI();

            const modal = document.getElementById('pcat-tutorial-modal');
            modal.classList.remove('hidden');

            // Dukung tombol keyboard A-E saat latihan pemanasan
            this.keydownHandler = (e) => {
                if (modal.classList.contains('hidden')) return;
                const keyMap = { a: 0, b: 1, c: 2, d: 3, e: 4 };
                const k = String(e.key || '').toLowerCase();
                if (k in keyMap) {
                    this.handleWarmupAnswer(keyMap[k]);
                }
            };
            document.addEventListener('keydown', this.keydownHandler);

            this.timerId = setInterval(() => {
                this.secondsLeft -= 1;
                this.updateTimerUI();
                if (this.secondsLeft <= 0) {
                    this.proceedNow();
                }
            }, 1000);
        },

        updateTimerUI() {
            const tEl = document.getElementById('pcat-tut-timer');
            const pEl = document.getElementById('pcat-tut-progress');
            if (tEl) {
                tEl.textContent = `${Math.max(0, this.secondsLeft)}s`;
                if (this.secondsLeft <= 5) {
                    tEl.classList.add('text-red-400');
                    tEl.classList.remove('text-[#FBBF24]');
                } else {
                    tEl.classList.remove('text-red-400');
                    tEl.classList.add('text-[#FBBF24]');
                }
            }
            if (pEl) {
                pEl.style.width = `${Math.max(0, (this.secondsLeft / 20) * 100)}%`;
            }
        },

        cleanupTimerAndKeys() {
            if (this.timerId) {
                clearInterval(this.timerId);
                this.timerId = null;
            }
            if (this.keydownHandler) {
                document.removeEventListener('keydown', this.keydownHandler);
                this.keydownHandler = null;
            }
        },

        cancel() {
            this.cleanupTimerAndKeys();
            const modal = document.getElementById('pcat-tutorial-modal');
            if (modal) modal.classList.add('hidden');
            this.pendingTypeKey = null;
            this.pendingCallback = null;
            safeNotify('Persiapan dibatalkan. Kuota paket Anda tetap utuh.');
        },

        proceedNow() {
            const cb = this.pendingCallback;
            this.cleanupTimerAndKeys();
            const modal = document.getElementById('pcat-tutorial-modal');
            if (modal) modal.classList.add('hidden');
            this.pendingTypeKey = null;
            this.pendingCallback = null;
            if (typeof cb === 'function') cb();
        }
    };

    /* =========================================================================
       FITUR 2: AUTO-LOGIN PERMANEN & SINKRON LINTAS DEVICE (HP <-> LAPTOP)
       ========================================================================= */
    const CrossDeviceSync = {
        saveAutoLoginData(info) {
            if (!info || !info.username) return;
            try {
                localStorage.setItem(STORAGE_KEY_AUTOLOGIN, JSON.stringify({
                    username: info.username,
                    region: info.region || 'DKI Jakarta',
                    target: info.target || 'AKPOL / BINTARA POLRI',
                    isOwner: Boolean(info.isOwner),
                    savedAt: Date.now()
                }));
            } catch (e) {}
        },

        getAutoLoginData() {
            try {
                const raw = localStorage.getItem(STORAGE_KEY_AUTOLOGIN);
                return raw ? JSON.parse(raw) : null;
            } catch (e) {
                return null;
            }
        },

        clearAutoLoginData() {
            try {
                localStorage.removeItem(STORAGE_KEY_AUTOLOGIN);
            } catch (e) {}
        },

        async fetchCloudProfileByUsername(rawUsername) {
            const clean = String(rawUsername || '').trim();
            if (!clean) return null;
            const userKey = normalizeUserKey(clean);

            let fbProf = null;
            let supaAcc = null;

            // 1. Cek Firebase /user_profiles/{userKey}
            if (typeof FIREBASE_DB_URL !== 'undefined' && FIREBASE_DB_URL && !FIREBASE_DB_URL.includes('GANTI_')) {
                try {
                    const res = await fetch(`${FIREBASE_DB_URL}/user_profiles/${encodeURIComponent(userKey)}.json`);
                    if (res.ok) {
                        const data = await res.json();
                        if (data && typeof data === 'object' && data.username) {
                            fbProf = data;
                        }
                    }
                } catch (e) {}
            }

            // 2. Cek Supabase device_accounts dengan username sama (case-insensitive)
            if (typeof SUPABASE_URL !== 'undefined' && typeof getSupabaseHeaders === 'function') {
                try {
                    const res = await fetch(
                        `${SUPABASE_URL}/rest/v1/device_accounts?username=ilike.${encodeURIComponent(clean)}&order=updated_at.desc&limit=5`,
                        { headers: getSupabaseHeaders() }
                    );
                    if (res.ok) {
                        const rows = await res.json();
                        if (Array.isArray(rows) && rows.length > 0) {
                            supaAcc = rows.reduce((best, r) => {
                                const bestBal = Number(best.balance || 0);
                                const rBal = Number(r.balance || 0);
                                return rBal > bestBal ? r : best;
                            }, rows[0]);
                        }
                    }
                } catch (e) {}
            }

            if (!fbProf && !supaAcc) return null;

            const fbQ = (fbProf && fbProf.quotas) || {};
            const supaQ = (supaAcc && supaAcc.quotas) || {};
            const demoConsumed = Boolean((fbProf && fbProf.demoConsumed) || (supaAcc && supaAcc.demo_consumed));

            const mergedBalance = Math.max(
                Number((fbProf && fbProf.balance) || 0),
                Number((supaAcc && supaAcc.balance) || 0)
            );

            const mergedQuotas = {
                demo: demoConsumed ? 0 : Math.max(Number(fbQ.demo || 0), Number(supaQ.demo || 0)),
                easy: Math.max(Number(fbQ.easy || 0), Number(supaQ.easy || 0)),
                hard: Math.max(Number(fbQ.hard || 0), Number(supaQ.hard || 0)),
                geo3: Math.max(Number(fbQ.geo3 || 0), Number(supaQ.geo3 || 0))
            };

            const mergedLocked = Array.from(new Set([
                ...((fbProf && Array.isArray(fbProf.lockedPackets)) ? fbProf.lockedPackets : []),
                ...((supaAcc && Array.isArray(supaAcc.locked_packets)) ? supaAcc.locked_packets : [])
            ]));

            return {
                username: (fbProf && fbProf.username) || (supaAcc && supaAcc.username) || clean,
                region: (fbProf && fbProf.region) || (supaAcc && supaAcc.region) || 'DKI Jakarta',
                target: (fbProf && fbProf.target) || (supaAcc && supaAcc.target_instansi) || 'AKPOL / BINTARA POLRI',
                balance: mergedBalance,
                quotas: mergedQuotas,
                demoConsumed,
                lockedPackets: mergedLocked,
                testHistory: (fbProf && Array.isArray(fbProf.testHistory)) ? fbProf.testHistory : [],
                deckState: (fbProf && fbProf.deckState) ? fbProf.deckState : null
            };
        },

        async pushCloudProfile(stateObj) {
            if (!stateObj || !stateObj.name || stateObj.isOwner) return;
            const userKey = normalizeUserKey(stateObj.name);
            const payload = {
                username: stateObj.name,
                region: stateObj.region || 'DKI Jakarta',
                target: stateObj.target || 'AKPOL / BINTARA POLRI',
                balance: Number(stateObj.balance || 0),
                quotas: stateObj.quotas || { demo: 0, easy: 0, hard: 0, geo3: 0 },
                demoConsumed: typeof deviceLock !== 'undefined' ? Boolean(deviceLock.demoConsumed) : false,
                lockedPackets: typeof deviceLock !== 'undefined' ? (deviceLock.lockedPackets || []) : [],
                testHistory: typeof deviceLock !== 'undefined' ? (deviceLock.testHistory || []).slice(-25) : [],
                deckState: QuestionEngine.loadDeckState(),
                lastDeviceId: typeof deviceLock !== 'undefined' ? deviceLock.deviceId : 'DEV-WEB',
                updatedAt: Date.now()
            };

            // 1. Simpan ke Firebase /user_profiles/{userKey}
            if (typeof FIREBASE_DB_URL !== 'undefined' && FIREBASE_DB_URL && !FIREBASE_DB_URL.includes('GANTI_')) {
                try {
                    await fetch(`${FIREBASE_DB_URL}/user_profiles/${encodeURIComponent(userKey)}.json`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(payload)
                    });
                } catch (e) {}
            }

            // 2. Perbarui semua baris device_accounts dengan username yang sama di Supabase agar lintas device tetap sinkron
            if (typeof SUPABASE_URL !== 'undefined' && typeof getSupabaseHeaders === 'function') {
                try {
                    await fetch(
                        `${SUPABASE_URL}/rest/v1/device_accounts?username=ilike.${encodeURIComponent(stateObj.name)}`,
                        {
                            method: 'PATCH',
                            headers: getSupabaseHeaders({ 'Prefer': 'return=minimal' }),
                            body: JSON.stringify({
                                balance: payload.balance,
                                quotas: payload.quotas,
                                demo_consumed: payload.demoConsumed,
                                locked_packets: payload.lockedPackets,
                                updated_at: new Date().toISOString()
                            })
                        }
                    );
                } catch (e) {}
            }
        },

        injectCrossDeviceControlsOnLanding() {
            const form = document.getElementById('registration-form');
            if (!form || document.getElementById('pcat-cross-device-bar')) return;

            const bar = document.createElement('div');
            bar.id = 'pcat-cross-device-bar';
            bar.className = 'flex items-center gap-2 pt-2 border-t border-[#EAE4DA] text-[11.5px] text-[#6E655D] select-none';
            bar.innerHTML = `
                <span class="w-4 h-4 rounded bg-[#B45309] text-white flex items-center justify-center text-[10px] font-bold shrink-0">✓</span>
                <span><strong class="text-[#1F1A17]">Auto-Login</strong> &amp; Sinkron Lintas Device aktif otomatis</span>
            `;
            form.appendChild(bar);
        },

        async performAutoLoginOnStartup() {
            // Jika sudah aktif di dashboard, cukup sinkronkan saldo/kuota terbaru dari cloud
            if (typeof userState !== 'undefined' && userState && !userState.isOwner) {
                const cloudProf = await this.fetchCloudProfileByUsername(userState.name);
                if (cloudProf) {
                    const prevBal = Number(userState.balance || 0);
                    userState.balance = Math.max(prevBal, Number(cloudProf.balance || 0));
                    userState.quotas = {
                        demo: cloudProf.demoConsumed ? 0 : Math.max(Number((userState.quotas && userState.quotas.demo) || 0), Number(cloudProf.quotas.demo || 0)),
                        easy: Math.max(Number((userState.quotas && userState.quotas.easy) || 0), Number(cloudProf.quotas.easy || 0)),
                        hard: Math.max(Number((userState.quotas && userState.quotas.hard) || 0), Number(cloudProf.quotas.hard || 0)),
                        geo3: Math.max(Number((userState.quotas && userState.quotas.geo3) || 0), Number(cloudProf.quotas.geo3 || 0))
                    };
                    if (typeof deviceLock !== 'undefined') {
                        deviceLock.boundBalance = userState.balance;
                        deviceLock.boundQuotas = { ...userState.quotas };
                        deviceLock.demoConsumed = Boolean(deviceLock.demoConsumed || cloudProf.demoConsumed);
                        localStorage.setItem(STORAGE_KEY_DEVICE, JSON.stringify(deviceLock));
                    }
                    localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(userState));
                    if (typeof window.updateDashboardUI === 'function') window.updateDashboardUI();
                }
                return;
            }

            // Cek apakah ada auto-login tersimpan di perangkat ini
            const savedAuto = this.getAutoLoginData();
            if (!savedAuto || !savedAuto.username || savedAuto.isOwner) return;

            const nameInput = document.getElementById('reg-fullname');
            const regionSelect = document.getElementById('reg-region');
            const targetSelect = document.getElementById('reg-target');

            if (nameInput) nameInput.value = savedAuto.username;
            if (regionSelect && savedAuto.region) {
                const hasOpt = Array.from(regionSelect.options).some(o => o.value === savedAuto.region);
                if (!hasOpt) {
                    const opt = document.createElement('option');
                    opt.value = savedAuto.region;
                    opt.textContent = savedAuto.region;
                    regionSelect.appendChild(opt);
                }
                regionSelect.value = savedAuto.region;
            }
            if (targetSelect && savedAuto.target) {
                targetSelect.value = savedAuto.target;
            }

            if (typeof window.handleLogin === 'function') {
                await window.handleLogin({ preventDefault: () => {} });
            }
        }
    };

    /* =========================================================================
       FITUR 3: ADMIN PANEL — INFO AKUN RINGKAS & TOP-UP SIMPLE
       ========================================================================= */
    const AdminAccountsManager = {
        accountsCache: [],
        searchQuery: '',

        async fetchAllAccountsReport() {
            const map = new Map();

            const ensureEntry = (rawName) => {
                const clean = String(rawName || '').trim();
                if (!clean) return null;
                const key = clean.toLowerCase();
                if (!map.has(key)) {
                    map.set(key, {
                        username: clean,
                        region: '-',
                        target: '-',
                        balance: 0,
                        quotas: { demo: 0, easy: 0, hard: 0, geo3: 0 },
                        scores: [],
                        avgRtList: [],
                        deviceIds: new Set()
                    });
                }
                return map.get(key);
            };

            // 1. Data lokal perangkat saat ini
            if (typeof deviceLock !== 'undefined' && deviceLock && deviceLock.boundUsername) {
                const acc = ensureEntry(deviceLock.boundUsername);
                if (acc) {
                    acc.region = deviceLock.boundRegion || acc.region;
                    acc.target = deviceLock.boundTarget || acc.target;
                    acc.balance = Math.max(acc.balance, Number(deviceLock.boundBalance || 0));
                    if (deviceLock.boundQuotas) acc.quotas = { ...deviceLock.boundQuotas };
                    if (deviceLock.deviceId) acc.deviceIds.add(deviceLock.deviceId);
                    (deviceLock.testHistory || []).forEach(h => {
                        if (Number(h.finalScore80) > 0) acc.scores.push(Number(h.finalScore80));
                        if (Number(h.avgRt) > 0) acc.avgRtList.push(Number(h.avgRt));
                    });
                }
            }

            // 2. Data participantLogs lokal
            if (typeof participantLogs !== 'undefined' && Array.isArray(participantLogs)) {
                participantLogs.forEach(p => {
                    if (p.isOwner || !p.name) return;
                    const acc = ensureEntry(p.name);
                    if (!acc) return;
                    if (p.region && p.region !== '-') acc.region = p.region;
                    if (p.target && p.target !== '-') acc.target = p.target;
                    if (typeof p.balance === 'number') acc.balance = Math.max(acc.balance, Number(p.balance || 0));
                    if (p.deviceId) acc.deviceIds.add(p.deviceId);
                    if (Number(p.score80) > 0 && acc.scores.length === 0) acc.scores.push(Number(p.score80));
                    if (Number(p.avgRt) > 0 && acc.avgRtList.length === 0) acc.avgRtList.push(Number(p.avgRt));
                });
            }

            // 3. Data Supabase (device_accounts & leaderboard_scores)
            if (typeof SUPABASE_URL !== 'undefined' && typeof getSupabaseHeaders === 'function') {
                try {
                    const [accRes, scoreRes] = await Promise.all([
                        fetch(`${SUPABASE_URL}/rest/v1/device_accounts?select=*&limit=250`, { headers: getSupabaseHeaders() }),
                        fetch(`${SUPABASE_URL}/rest/v1/leaderboard_scores?select=username,score_80,avg_rt,region,target_instansi&limit=500`, { headers: getSupabaseHeaders() })
                    ]);

                    if (accRes.ok) {
                        const rows = await accRes.json();
                        if (Array.isArray(rows)) {
                            rows.forEach(r => {
                                const acc = ensureEntry(r.username);
                                if (!acc) return;
                                if (r.region) acc.region = r.region;
                                if (r.target_instansi) acc.target = r.target_instansi;
                                acc.balance = Math.max(acc.balance, Number(r.balance || 0));
                                if (r.quotas && typeof r.quotas === 'object') {
                                    acc.quotas = {
                                        demo: Math.max(Number(acc.quotas.demo || 0), Number(r.quotas.demo || 0)),
                                        easy: Math.max(Number(acc.quotas.easy || 0), Number(r.quotas.easy || 0)),
                                        hard: Math.max(Number(acc.quotas.hard || 0), Number(r.quotas.hard || 0)),
                                        geo3: Math.max(Number(acc.quotas.geo3 || 0), Number(r.quotas.geo3 || 0))
                                    };
                                }
                                if (r.device_id) acc.deviceIds.add(r.device_id);
                            });
                        }
                    }

                    if (scoreRes.ok) {
                        const scores = await scoreRes.json();
                        if (Array.isArray(scores)) {
                            const byUser = new Map();
                            scores.forEach(s => {
                                const acc = ensureEntry(s.username);
                                if (!acc) return;
                                if (s.region && acc.region === '-') acc.region = s.region;
                                if (s.target_instansi && acc.target === '-') acc.target = s.target_instansi;
                                const k = acc.username.toLowerCase();
                                if (!byUser.has(k)) byUser.set(k, { scores: [], rts: [] });
                                if (Number(s.score_80) > 0) byUser.get(k).scores.push(Number(s.score_80));
                                if (Number(s.avg_rt) > 0) byUser.get(k).rts.push(Number(s.avg_rt));
                            });
                            byUser.forEach((vals, k) => {
                                const acc = map.get(k);
                                if (acc && vals.scores.length >= acc.scores.length) {
                                    acc.scores = vals.scores;
                                    acc.avgRtList = vals.rts;
                                }
                            });
                        }
                    }
                } catch (e) {}
            }

            // 4. Data Firebase (/user_profiles & /device_locks)
            if (typeof FIREBASE_DB_URL !== 'undefined' && FIREBASE_DB_URL && !FIREBASE_DB_URL.includes('GANTI_')) {
                try {
                    const [profRes, lockRes] = await Promise.all([
                        fetch(`${FIREBASE_DB_URL}/user_profiles.json`),
                        fetch(`${FIREBASE_DB_URL}/device_locks.json`)
                    ]);

                    if (profRes.ok) {
                        const profs = await profRes.json();
                        if (profs && typeof profs === 'object') {
                            Object.values(profs).forEach(p => {
                                const acc = ensureEntry(p && p.username);
                                if (!acc) return;
                                if (p.region) acc.region = p.region;
                                if (p.target) acc.target = p.target;
                                acc.balance = Math.max(acc.balance, Number(p.balance || 0));
                                if (p.quotas && typeof p.quotas === 'object') {
                                    acc.quotas = {
                                        demo: Math.max(Number(acc.quotas.demo || 0), Number(p.quotas.demo || 0)),
                                        easy: Math.max(Number(acc.quotas.easy || 0), Number(p.quotas.easy || 0)),
                                        hard: Math.max(Number(acc.quotas.hard || 0), Number(p.quotas.hard || 0)),
                                        geo3: Math.max(Number(acc.quotas.geo3 || 0), Number(p.quotas.geo3 || 0))
                                    };
                                }
                                if (p.lastDeviceId) acc.deviceIds.add(p.lastDeviceId);
                                if (Array.isArray(p.testHistory) && p.testHistory.length > acc.scores.length) {
                                    acc.scores = p.testHistory.map(h => Number(h.finalScore80 || 0)).filter(v => v > 0);
                                    acc.avgRtList = p.testHistory.map(h => Number(h.avgRt || 0)).filter(v => v > 0);
                                }
                            });
                        }
                    }

                    if (lockRes.ok) {
                        const locks = await lockRes.json();
                        if (locks && typeof locks === 'object') {
                            Object.values(locks).forEach(l => {
                                const acc = ensureEntry(l && l.boundUsername);
                                if (!acc) return;
                                if (l.boundRegion && acc.region === '-') acc.region = l.boundRegion;
                                if (l.boundTarget && acc.target === '-') acc.target = l.boundTarget;
                                acc.balance = Math.max(acc.balance, Number(l.boundBalance || 0));
                                if (l.deviceId) acc.deviceIds.add(l.deviceId);
                            });
                        }
                    }
                } catch (e) {}
            }

            // Hitung agregasi rata-rata & progres tiap akun
            this.accountsCache = Array.from(map.values()).map(acc => {
                const sessionsCount = acc.scores.length;
                const avgScore = sessionsCount > 0
                    ? Number((acc.scores.reduce((a, b) => a + b, 0) / sessionsCount).toFixed(1))
                    : 0;
                const maxScore = sessionsCount > 0 ? Math.max(...acc.scores) : 0;
                const avgRt = acc.avgRtList.length > 0
                    ? Number((acc.avgRtList.reduce((a, b) => a + b, 0) / acc.avgRtList.length).toFixed(2))
                    : 0;

                return {
                    ...acc,
                    sessionsCount,
                    avgScore,
                    maxScore,
                    avgRt,
                    deviceCount: Math.max(1, acc.deviceIds.size)
                };
            });

            this.syncDatalistWithCloudAccounts();
            this.renderPanel();
        },

        syncDatalistWithCloudAccounts() {
            const datalist = document.getElementById('adm-participant-datalist');
            if (!datalist) return;
            const existing = new Set(Array.from(datalist.options).map(o => o.value.toLowerCase()));
            (this.accountsCache || []).forEach(acc => {
                if (acc.username && !existing.has(acc.username.toLowerCase())) {
                    const opt = document.createElement('option');
                    opt.value = acc.username;
                    datalist.appendChild(opt);
                    existing.add(acc.username.toLowerCase());
                }
            });
        },

        findAccountByUsername(rawName) {
            const q = String(rawName || '').trim().toLowerCase();
            if (!q) return null;
            return (this.accountsCache || []).find(a => a.username.toLowerCase() === q) || null;
        },

        ensureAdminPanelDOM() {
            const grantInput = document.getElementById('adm-grant-username');
            const grantForm = grantInput ? grantInput.closest('form') : null;
            const walletCard = grantForm ? grantForm.parentElement : null;
            if (!walletCard || document.getElementById('pcat-inline-account-box')) return;

            // Sisipkan box info akun ringkas tepat di bawah form Isi / Atur Saldo Peserta
            const wrapper = document.createElement('div');
            wrapper.id = 'pcat-inline-account-box';
            wrapper.className = 'pt-3 border-t border-[#EAE4DA] space-y-3';
            wrapper.innerHTML = `
                <!-- Kartu Info Akun (Hanya muncul saat username peserta dipilih / diketik) -->
                <div id="pcat-selected-account-card" class="hidden p-3.5 rounded-xl bg-[#FAF8F4] border border-[#0F766E]/35 space-y-2.5 fade-in">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <div id="pcat-sel-name" class="font-heading font-extrabold text-sm text-[#1F1A17]">-</div>
                            <div id="pcat-sel-meta" class="text-[11px] text-[#6E655D]">-</div>
                        </div>
                        <span id="pcat-sel-balance" class="px-2.5 py-1 rounded-lg bg-[#0F766E]/10 text-[#0F766E] font-mono-code font-bold text-xs">Rp 0</span>
                    </div>
                    <div class="grid grid-cols-3 gap-2 text-center">
                        <div class="p-2 rounded-lg bg-white border border-[#EAE4DA]">
                            <div class="text-[9.5px] font-mono-code text-[#6E655D]">RATA-RATA</div>
                            <div id="pcat-sel-avg" class="font-mono-code font-extrabold text-xs text-[#B45309] mt-0.5">-</div>
                        </div>
                        <div class="p-2 rounded-lg bg-white border border-[#EAE4DA]">
                            <div class="text-[9.5px] font-mono-code text-[#6E655D]">SESI / MAX</div>
                            <div id="pcat-sel-sessions" class="font-mono-code font-bold text-xs text-[#1F1A17] mt-0.5">0×</div>
                        </div>
                        <div class="p-2 rounded-lg bg-white border border-[#EAE4DA]">
                            <div class="text-[9.5px] font-mono-code text-[#6E655D]">KUOTA AKTIF</div>
                            <div id="pcat-sel-quotas" class="font-mono-code font-bold text-[10.5px] text-[#1F1A17] mt-0.5">L1:0 L2:0 L3:0</div>
                        </div>
                    </div>
                </div>

                <!-- Bar Aksi Ringkas: Buka/Tutup Daftar Akun & Unduh CSV -->
                <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <button type="button" id="adm-acc-toggle-list-btn" class="inline-flex items-center gap-1.5 font-heading font-bold text-[#0F766E] hover:underline cursor-pointer">
                        <span id="adm-acc-toggle-label">▸ Lihat Daftar Akun (0)</span>
                    </button>
                    <div class="flex items-center gap-2">
                        <button type="button" id="adm-acc-sync-btn" class="px-2.5 py-1 rounded-lg bg-[#FAF8F4] hover:bg-[#FEF3C7] border border-[#D6CCBE] text-[11px] font-semibold text-[#1F1A17] cursor-pointer transition">
                            ↻ Sinkron
                        </button>
                        <button type="button" id="adm-acc-csv-btn" class="px-2.5 py-1 rounded-lg bg-[#1E1916] hover:bg-[#332B26] text-[#FDE68A] text-[11px] font-semibold cursor-pointer transition">
                            CSV
                        </button>
                    </div>
                </div>

                <!-- Daftar Akun Ringkas (Tersembunyi secara default agar Admin Panel tetap bersih) -->
                <div id="adm-acc-drawer" class="hidden space-y-2">
                    <input type="text" id="adm-acc-search" placeholder="Filter cepat nama / wilayah..." class="w-full px-3 py-1.5 rounded-lg bg-[#FAF8F4] border border-[#D6CCBE] text-xs text-[#1F1A17] focus:bg-white focus:border-[#0F766E] focus:outline-none">
                    <div id="adm-acc-compact-list" class="max-h-[210px] overflow-y-auto divide-y divide-[#EAE4DA] border border-[#EAE4DA] rounded-xl bg-white"></div>
                </div>
            `;
            walletCard.appendChild(wrapper);

            grantInput.addEventListener('input', () => this.renderSelectedAccountCard());
            grantInput.addEventListener('change', () => this.renderSelectedAccountCard());

            grantForm.addEventListener('submit', () => {
                setTimeout(() => this.fetchAllAccountsReport(), 500);
            });

            document.getElementById('adm-acc-toggle-list-btn').addEventListener('click', () => {
                const drawer = document.getElementById('adm-acc-drawer');
                if (!drawer) return;
                drawer.classList.toggle('hidden');
                this.updateToggleLabel();
            });

            document.getElementById('adm-acc-sync-btn').addEventListener('click', () => {
                safeNotify('Menyinkronkan daftar akun & saldo dari cloud...');
                this.fetchAllAccountsReport();
            });

            document.getElementById('adm-acc-csv-btn').addEventListener('click', () => this.exportCSV());

            document.getElementById('adm-acc-search').addEventListener('input', (e) => {
                this.searchQuery = (e.target.value || '').trim().toLowerCase();
                this.renderCompactList();
            });
        },

        updateToggleLabel() {
            const lbl = document.getElementById('adm-acc-toggle-label');
            const drawer = document.getElementById('adm-acc-drawer');
            const count = (this.accountsCache || []).length;
            if (!lbl) return;
            const isOpen = drawer && !drawer.classList.contains('hidden');
            lbl.textContent = isOpen ? `▾ Sembunyikan Daftar Akun (${count})` : `▸ Lihat Daftar Akun (${count})`;
        },

        renderSelectedAccountCard() {
            const inp = document.getElementById('adm-grant-username');
            const card = document.getElementById('pcat-selected-account-card');
            if (!inp || !card) return;

            const acc = this.findAccountByUsername(inp.value);
            if (!acc) {
                card.classList.add('hidden');
                return;
            }

            card.classList.remove('hidden');
            document.getElementById('pcat-sel-name').textContent = acc.username;
            document.getElementById('pcat-sel-meta').textContent = `${acc.region} • ${acc.target}`;
            document.getElementById('pcat-sel-balance').textContent = `Rp ${Number(acc.balance || 0).toLocaleString('id-ID')}`;
            document.getElementById('pcat-sel-avg').textContent = acc.sessionsCount > 0 ? `${acc.avgScore} / 80` : 'Belum tes';
            document.getElementById('pcat-sel-sessions').textContent = acc.sessionsCount > 0 ? `${acc.sessionsCount}× (Max ${acc.maxScore})` : '0×';
            const q = acc.quotas || {};
            document.getElementById('pcat-sel-quotas').textContent = `L1:${Number(q.easy || 0)} L2:${Number(q.hard || 0)} L3:${Number(q.geo3 || 0)}`;
        },

        renderCompactList() {
            const listEl = document.getElementById('adm-acc-compact-list');
            if (!listEl) return;

            const filtered = (this.accountsCache || [])
                .filter(a => {
                    if (!this.searchQuery) return true;
                    return a.username.toLowerCase().includes(this.searchQuery) ||
                        (a.region || '').toLowerCase().includes(this.searchQuery);
                })
                .sort((a, b) => b.balance - a.balance || b.avgScore - a.avgScore);

            if (filtered.length === 0) {
                listEl.innerHTML = `<div class="p-3 text-center text-xs text-[#6E655D]">Belum ada akun cocok. Klik ↻ Sinkron.</div>`;
                return;
            }

            listEl.innerHTML = filtered.map(acc => {
                const safeUserAttr = escapeHtml(acc.username).replace(/'/g, '&#39;');
                const avgText = acc.sessionsCount > 0 ? `Avg ${acc.avgScore}/80 (${acc.sessionsCount}×)` : 'Belum tes';
                return `
                    <button type="button" onclick="window.__pcatPickUserToGrant('${safeUserAttr}')" class="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-[#FAF8F4] transition cursor-pointer">
                        <div class="min-w-0">
                            <div class="font-heading font-bold text-xs text-[#1F1A17] truncate">${escapeHtml(acc.username)}</div>
                            <div class="text-[10px] text-[#6E655D] truncate">${escapeHtml(acc.region)} • ${avgText}</div>
                        </div>
                        <span class="font-mono-code font-bold text-xs text-[#0F766E] shrink-0">Rp ${Number(acc.balance || 0).toLocaleString('id-ID')}</span>
                    </button>
                `;
            }).join('');
        },

        renderPanel() {
            this.ensureAdminPanelDOM();
            this.updateToggleLabel();
            this.renderSelectedAccountCard();
            this.renderCompactList();
        },

        exportCSV() {
            const rows = this.accountsCache || [];
            if (rows.length === 0) {
                safeNotify('Belum ada data akun untuk diekspor.');
                return;
            }
            const header = ['Username', 'Wilayah', 'Target', 'Saldo (Rp)', 'Jumlah Sesi', 'Rata-rata Skor (/80)', 'Skor Tertinggi', 'Rata-rata Respon (dtk)', 'Kuota L1', 'Kuota L2', 'Kuota L3'];
            const csvLines = [header.join(',')];
            rows.forEach(a => {
                const q = a.quotas || {};
                const line = [
                    `"${String(a.username || '').replace(/"/g, '""')}"`,
                    `"${String(a.region || '').replace(/"/g, '""')}"`,
                    `"${String(a.target || '').replace(/"/g, '""')}"`,
                    Number(a.balance || 0),
                    a.sessionsCount,
                    a.avgScore,
                    a.maxScore,
                    a.avgRt,
                    Number(q.easy || 0),
                    Number(q.hard || 0),
                    Number(q.geo3 || 0)
                ];
                csvLines.push(line.join(','));
            });
            const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `laporan-peserta-precision-${new Date().toISOString().slice(0, 10)}.csv`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            safeNotify('Laporan perkembangan peserta (CSV) berhasil diunduh.');
        }
    };

    /* =========================================================================
       FITUR 4: ENGINE PEMBAGIAN SOAL ANTI-PENGULANGAN >= 95% & FULL POOL
       Memastikan:
       - Seluruh rumpun lama & baru (28+ rumpun + unggahan admin) keluar merata
       - Semua 10 kolom dalam 1 sesi memakai 10 rumpun berbeda (tidak di-copy 1-5)
       - Percobaan berikutnya memblokir rumpun sesi sebelumnya (>= 95% baru)
       - Menyisipkan variasi campuran lintas rumpun agar peserta terus beradaptasi
       ========================================================================= */
    const QuestionEngine = {
        loadDeckState() {
            try {
                const raw = localStorage.getItem(STORAGE_KEY_DECK);
                const parsed = raw ? JSON.parse(raw) : {};
                return {
                    bags: parsed.bags || {},
                    lastSessionKeys: parsed.lastSessionKeys || {},
                    sessionCounter: Number(parsed.sessionCounter || 0)
                };
            } catch (e) {
                return { bags: {}, lastSessionKeys: {}, sessionCounter: 0 };
            }
        },

        saveDeckState(state) {
            try {
                localStorage.setItem(STORAGE_KEY_DECK, JSON.stringify(state));
            } catch (e) {}
        },

        collectFullPoolForCategory(catKey) {
            const pool = [];

            // 1. Kumpulkan seluruh unggahan gambar kustom Admin untuk katalog ini
            if (typeof customCatalogClusters !== 'undefined' && customCatalogClusters && Array.isArray(customCatalogClusters[catKey])) {
                customCatalogClusters[catKey].forEach((c, idx) => {
                    if (c && Array.isArray(c.images) && c.images.length === 5) {
                        pool.push({
                            key: `custom_${catKey}_${c.id || idx}`,
                            isSvg: true,
                            items: c.images.map((src, i) => `<img src="${src}" alt="Stimulus ${i + 1}" draggable="false" />`)
                        });
                    }
                });
            }

            // 2. Kumpulkan seluruh bank soal bawaan + eksternal (BANK_SOAL_KECERMATAN)
            if (typeof BANK_SOAL_KECERMATAN !== 'undefined' && BANK_SOAL_KECERMATAN) {
                if (catKey === 'easy' && Array.isArray(BANK_SOAL_KECERMATAN.mudah)) {
                    BANK_SOAL_KECERMATAN.mudah.forEach((row, idx) => {
                        if (Array.isArray(row) && row.length >= 5) {
                            pool.push({
                                key: `easy_std_${idx}`,
                                isSvg: false,
                                items: row.slice(0, 5)
                            });
                        }
                    });
                } else if (catKey === 'hard' && Array.isArray(BANK_SOAL_KECERMATAN.sulit)) {
                    BANK_SOAL_KECERMATAN.sulit.forEach((row, idx) => {
                        if (Array.isArray(row) && row.length >= 5) {
                            pool.push({
                                key: `hard_std_${idx}`,
                                isSvg: false,
                                items: row.slice(0, 5)
                            });
                        }
                    });
                    if (typeof sysSettings !== 'undefined' && Array.isArray(sysSettings.customGlyphs) && sysSettings.customGlyphs.length >= 5) {
                        pool.push({
                            key: 'hard_custom_glyphs',
                            isSvg: false,
                            items: sysSettings.customGlyphs.slice(0, 5)
                        });
                    }
                } else if (catKey === 'geo3' && Array.isArray(BANK_SOAL_KECERMATAN.polaDasar)) {
                    BANK_SOAL_KECERMATAN.polaDasar.forEach((rumpun, idx) => {
                        const arr = rumpun && Array.isArray(rumpun.simbol) ? rumpun.simbol : null;
                        if (arr && arr.length >= 5) {
                            pool.push({
                                key: `geo3_rumpun_${rumpun.id != null ? rumpun.id : idx}`,
                                isSvg: true,
                                items: arr.slice(0, 5)
                            });
                        }
                    });
                }
            }

            return pool;
        },

        buildHybridCrossCluster(pool, isSvgTarget) {
            const matching = pool.filter(p => p.isSvg === isSvgTarget);
            if (matching.length < 2) return null;
            const pickedClusters = shuffleFisherYates(matching).slice(0, Math.min(5, matching.length));
            const mixedItems = [];
            const usedSet = new Set();

            // Ambil masing-masing 1 item dari rumpun yang berbeda agar benar-benar bervariasi
            for (let pass = 0; pass < 3 && mixedItems.length < 5; pass++) {
                for (const cl of pickedClusters) {
                    if (mixedItems.length >= 5) break;
                    const candidates = shuffleFisherYates(cl.items);
                    const found = candidates.find(it => !usedSet.has(it));
                    if (found) {
                        usedSet.add(found);
                        mixedItems.push(found);
                    }
                }
            }

            if (mixedItems.length < 5) return null;
            return {
                key: `hybrid_${Date.now()}_${Math.floor(cryptoRandomFloat() * 9999)}`,
                isSvg: isSvgTarget,
                items: shuffleFisherYates(mixedItems)
            };
        },

        drawFromShuffleBag(catKey, count, deckState, previewOnly) {
            const pool = this.collectFullPoolForCategory(catKey);
            if (pool.length === 0) return [];

            const poolByKey = new Map(pool.map(p => [p.key, p]));
            const allKeys = pool.map(p => p.key);

            // Jika hanya preview (contoh soal / pemanasan), ambil acak tanpa mengubah deck
            if (previewOnly) {
                return shuffleFisherYates(pool).slice(0, count).map(p => ({
                    key: p.key,
                    isSvg: p.isSvg,
                    items: shuffleFisherYates(p.items)
                }));
            }

            const lastKeys = new Set(deckState.lastSessionKeys[catKey] || []);
            let bag = Array.isArray(deckState.bags[catKey])
                ? deckState.bags[catKey].filter(k => poolByKey.has(k))
                : [];

            // Tambahkan rumpun baru yang belum masuk ke bag agar tidak pernah terlewat
            const bagSet = new Set(bag);
            const newlyAdded = allKeys.filter(k => !bagSet.has(k) && !lastKeys.has(k));
            if (newlyAdded.length > 0) {
                bag = shuffleFisherYates([...bag, ...newlyAdded]);
            }

            const drawn = [];
            const drawnKeys = new Set();

            const refillBag = (avoidSet) => {
                let fresh = allKeys.filter(k => !avoidSet.has(k) && !drawnKeys.has(k));
                if (fresh.length === 0) {
                    fresh = allKeys.filter(k => !drawnKeys.has(k));
                }
                if (fresh.length === 0) {
                    fresh = [...allKeys];
                }
                return shuffleFisherYates(fresh);
            };

            while (drawn.length < count) {
                if (bag.length === 0) {
                    bag = refillBag(lastKeys);
                }

                // Prioritaskan item yang TIDAK keluar di sesi sebelumnya (anti-repeat >= 95%)
                let pickIdx = bag.findIndex(k => !lastKeys.has(k) && !drawnKeys.has(k));
                if (pickIdx === -1) {
                    // Coba isi ulang dengan item yang belum pernah dipakai di sesi terakhir
                    const freshUnused = allKeys.filter(k => !lastKeys.has(k) && !drawnKeys.has(k));
                    if (freshUnused.length > 0) {
                        bag = shuffleFisherYates([...bag, ...freshUnused]);
                        pickIdx = bag.findIndex(k => !lastKeys.has(k) && !drawnKeys.has(k));
                    }
                }
                if (pickIdx === -1) {
                    pickIdx = bag.findIndex(k => !drawnKeys.has(k));
                }
                if (pickIdx === -1) {
                    pickIdx = 0;
                }

                const chosenKey = bag.splice(pickIdx, 1)[0];
                const itemObj = poolByKey.get(chosenKey);
                if (itemObj) {
                    drawn.push({
                        key: itemObj.key,
                        isSvg: itemObj.isSvg,
                        items: shuffleFisherYates(itemObj.items)
                    });
                    drawnKeys.add(itemObj.key);
                } else {
                    break;
                }
            }

            // Sisipkan 2 kolom variasi campuran lintas rumpun (untuk geo3/easy/hard jika pool cukup besar)
            if (drawn.length >= 6 && pool.length >= 6) {
                const isSvgTarget = catKey === 'geo3' || drawn[0].isSvg;
                const hybrid1 = this.buildHybridCrossCluster(pool, isSvgTarget);
                const hybrid2 = this.buildHybridCrossCluster(pool, isSvgTarget);
                if (hybrid1) drawn[drawn.length - 1] = hybrid1;
                if (hybrid2 && drawn.length >= 8) drawn[Math.floor(drawn.length / 2)] = hybrid2;
            }

            deckState.bags[catKey] = bag;
            deckState.lastSessionKeys[catKey] = Array.from(drawnKeys);
            return shuffleFisherYates(drawn);
        },

        buildVariedColumnSets(typeKey, packetId, options = {}) {
            const previewOnly = Boolean(options && options.previewOnly);
            const deckState = this.loadDeckState();
            let sets = [];

            if (typeKey === 'demo') {
                // Demo: campuran seimbang dari easy (3), hard (3), dan geo3 (4)
                const easyPart = this.drawFromShuffleBag('easy', 3, deckState, previewOnly);
                const hardPart = this.drawFromShuffleBag('hard', 3, deckState, previewOnly);
                const geoPart = this.drawFromShuffleBag('geo3', 4, deckState, previewOnly);
                sets = shuffleFisherYates([...easyPart, ...hardPart, ...geoPart]).slice(0, 10);
            } else {
                const cat = (typeKey === 'easy' || typeKey === 'hard' || typeKey === 'geo3') ? typeKey : 'geo3';
                sets = this.drawFromShuffleBag(cat, 10, deckState, previewOnly);
            }

            if (!previewOnly) {
                deckState.sessionCounter = (deckState.sessionCounter || 0) + 1;
                this.saveDeckState(deckState);
            }

            // Pastikan selalu tepat 10 kolom valid
            while (sets.length < 10 && sets.length > 0) {
                const base = sets[sets.length % sets.length];
                sets.push({ isSvg: base.isSvg, items: shuffleFisherYates(base.items) });
            }

            return sets.map(s => ({
                isSvg: Boolean(s.isSvg),
                items: shuffleFisherYates(s.items)
            }));
        }
    };

    /* =========================================================================
       BRIDGE GLOBAL UNTUK KLIK DI DAFTAR AKUN ADMIN
       ========================================================================= */
    window.__pcatPickUserToGrant = function (username) {
        const inp = document.getElementById('adm-grant-username');
        if (inp) {
            inp.value = username;
            inp.focus();
            if (typeof window.refreshAdminGrantBalancePreview === 'function') {
                window.refreshAdminGrantBalancePreview();
            }
            AdminAccountsManager.renderSelectedAccountCard();
            inp.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    };

    /* =========================================================================
       INTEGRASI HOOK (MONKEY-PATCH NON-DESTRUKTIF KE FUNGSI INDEX.HTML)
       ========================================================================= */
    function installUpgrades() {
        // 1. Hook buildPacketColumnSets -> Gunakan Engine Anti-Repeat >= 95% & Full Pool
        if (typeof window.buildPacketColumnSets === 'function') {
            const origBuildSets = window.buildPacketColumnSets;
            window.buildPacketColumnSets = function (typeKey, packetId) {
                try {
                    const sets = QuestionEngine.buildVariedColumnSets(typeKey, packetId, { previewOnly: false });
                    if (Array.isArray(sets) && sets.length === 10) {
                        return sets;
                    }
                } catch (err) {
                    console.warn('[Precision Upgrade] Fallback ke buildPacketColumnSets bawaan:', err);
                }
                return origBuildSets(typeKey, packetId);
            };
        }

        // 2. Hook startExamSession -> Tampilkan Halaman Tutorial & Pemanasan 20 Detik dulu
        if (typeof window.startExamSession === 'function') {
            const origStartExam = window.startExamSession;
            window.startExamSession = function (typeKey) {
                if (typeof userState === 'undefined' || !userState) return;

                // Cek mode maintenance terlebih dahulu
                if (typeof maintenanceConfig !== 'undefined' && maintenanceConfig.enabled && !adminUnlocked && !userState.isOwner) {
                    if (typeof window.applyMaintenanceOverlay === 'function') window.applyMaintenanceOverlay();
                    safeNotify('Sistem sedang dalam mode maintenance. Mohon tunggu sebentar.');
                    return;
                }

                // Validasi kuota sebelum membuka halaman tutorial 20 detik
                if (!userState.isOwner) {
                    if (typeKey === 'demo' && ((userState.quotas && userState.quotas.demo <= 0) || (typeof deviceLock !== 'undefined' && deviceLock.demoConsumed))) {
                        safeNotify('Kuota Demo 1× pada perangkat ini sudah terpakai. Silakan pilih paket latihan.');
                        return;
                    }
                    if (!userState.quotas || (userState.quotas[typeKey] || 0) <= 0) {
                        safeNotify('Kuota simulasi habis. Silakan Top-Up saldo dan beli paket latihan.');
                        if (typeof window.switchDashTab === 'function') window.switchDashTab('katalog');
                        return;
                    }
                }

                // Tampilkan Tutorial & Pemanasan 20 Detik sesuai paket, lalu jalankan ujian
                PreExamTutorial.open(typeKey, () => {
                    origStartExam(typeKey);
                });
            };
        }

        // 3. Hook handleLogin -> Dukung Login Lintas Device & Auto-Login (Otomatis Selalu Aktif)
        if (typeof window.handleLogin === 'function') {
            const origHandleLogin = window.handleLogin;
            window.handleLogin = async function (e) {
                if (e && typeof e.preventDefault === 'function') e.preventDefault();

                const nameInput = document.getElementById('reg-fullname');
                const regionSelect = document.getElementById('reg-region');
                const targetSelect = document.getElementById('reg-target');

                const rawInputName = ((nameInput && nameInput.value) || '').trim();
                if (!rawInputName) {
                    safeNotify('Silakan masukkan Username / Nama Lengkap Peserta.');
                    return;
                }

                const parsedAuth = (typeof parseAdminPinFromUsername === 'function')
                    ? parseAdminPinFromUsername(rawInputName)
                    : { cleanName: rawInputName, hasPinTag: false, pin: null };

                // Jika bukan admin PIN, cek apakah username ini sudah pernah terdaftar di cloud (HP/Laptop lain)
                if (!parsedAuth.hasPinTag) {
                    safeNotify('Memeriksa akun lintas perangkat di cloud...');
                    const cloudProf = await CrossDeviceSync.fetchCloudProfileByUsername(rawInputName);

                    if (cloudProf) {
                        if (typeof deviceLock !== 'undefined') {
                            deviceLock.boundUsername = cloudProf.username;
                            deviceLock.boundRegion = cloudProf.region || (regionSelect && regionSelect.value) || 'DKI Jakarta';
                            deviceLock.boundTarget = cloudProf.target || (targetSelect && targetSelect.value) || 'AKPOL / BINTARA POLRI';
                            deviceLock.boundBalance = Number(cloudProf.balance || 0);
                            deviceLock.boundQuotas = { ...cloudProf.quotas };
                            deviceLock.demoConsumed = Boolean(cloudProf.demoConsumed);
                            deviceLock.lockedPackets = Array.from(new Set([...(deviceLock.lockedPackets || []), ...(cloudProf.lockedPackets || [])]));
                            if (Array.isArray(cloudProf.testHistory) && cloudProf.testHistory.length > 0) {
                                deviceLock.testHistory = cloudProf.testHistory;
                                deviceLock.lastEvaluation = cloudProf.testHistory[cloudProf.testHistory.length - 1];
                            }
                            if (cloudProf.deckState) {
                                QuestionEngine.saveDeckState(cloudProf.deckState);
                            }
                            localStorage.setItem(STORAGE_KEY_DEVICE, JSON.stringify(deviceLock));
                        }

                        if (regionSelect && cloudProf.region) {
                            const hasOpt = Array.from(regionSelect.options).some(o => o.value === cloudProf.region);
                            if (!hasOpt) {
                                const opt = document.createElement('option');
                                opt.value = cloudProf.region;
                                opt.textContent = cloudProf.region;
                                regionSelect.appendChild(opt);
                            }
                            regionSelect.value = cloudProf.region;
                        }
                        if (targetSelect && cloudProf.target) {
                            targetSelect.value = cloudProf.target;
                        }
                    }
                }

                origHandleLogin({ preventDefault: () => {} });

                // Auto-Login & Sinkron Cloud selalu aktif otomatis tanpa bisa dimatikan
                if (typeof userState !== 'undefined' && userState) {
                    CrossDeviceSync.saveAutoLoginData({
                        username: userState.name,
                        region: userState.region,
                        target: userState.target,
                        isOwner: userState.isOwner
                    });
                    CrossDeviceSync.pushCloudProfile(userState);
                }
            };
        }

        // 4. Hook saveUserState & logoutParticipant -> Sinkron otomatis ke cloud & bersihkan auto-login saat keluar
        if (typeof window.saveUserState === 'function') {
            const origSaveUser = window.saveUserState;
            window.saveUserState = function () {
                origSaveUser();
                if (typeof userState !== 'undefined' && userState && !userState.isOwner) {
                    CrossDeviceSync.pushCloudProfile(userState);
                }
            };
        }

        if (typeof window.logoutParticipant === 'function') {
            const origLogout = window.logoutParticipant;
            window.logoutParticipant = function () {
                CrossDeviceSync.clearAutoLoginData();
                origLogout();
            };
        }

        // 5. Hook renderAdminDashboard -> Sisipkan Info Akun Ringkas di bagian Tambah Saldo
        if (typeof window.renderAdminDashboard === 'function') {
            const origRenderAdmin = window.renderAdminDashboard;
            window.renderAdminDashboard = function () {
                origRenderAdmin();
                AdminAccountsManager.ensureAdminPanelDOM();
                AdminAccountsManager.fetchAllAccountsReport();
            };
        }

        // Sinkronkan juga perubahan saldo saat Admin menekan "Set Saldo" atau "+ Tambah"
        if (typeof window.applyBalanceChangeToParticipant === 'function') {
            const origApplyBalance = window.applyBalanceChangeToParticipant;
            window.applyBalanceChangeToParticipant = async function (targetName, amountVal, mode) {
                await origApplyBalance(targetName, amountVal, mode);
                const prof = await CrossDeviceSync.fetchCloudProfileByUsername(targetName);
                if (prof) {
                    const nextBal = mode === 'set'
                        ? Math.round(Number(amountVal) || 0)
                        : Number(prof.balance || 0) + Math.round(Number(amountVal) || 0);
                    await CrossDeviceSync.pushCloudProfile({
                        name: prof.username,
                        region: prof.region,
                        target: prof.target,
                        balance: nextBal,
                        quotas: prof.quotas,
                        isOwner: false
                    });
                }
                await AdminAccountsManager.fetchAllAccountsReport();
            };
        }

        // Jalankan inisialisasi UI Landing & Auto-Login saat halaman siap
        CrossDeviceSync.injectCrossDeviceControlsOnLanding();
        CrossDeviceSync.performAutoLoginOnStartup();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', installUpgrades);
    } else {
        installUpgrades();
    }
})();
