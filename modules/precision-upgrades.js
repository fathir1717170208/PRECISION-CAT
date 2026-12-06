/* =============================================================================
   FILE: modules/precision-upgrades.js
   Modul Ekstensi Terpisah untuk Precision CAT (Plug & Play — Cukup 1 Baris <script>)
   
   Mencakup 4 Peningkatan Utama:
   1. Halaman Tutorial Interaktif & Hitung Mundur 20 Detik sebelum mulai tes
      (otomatis menyesuaikan tipe paket: Demo, Level 1, Level 2, Level 3).
   2. Auto-Login & Sinkronisasi Lintas Perangkat (HP <-> Laptop) berdasarkan
      username, menyinkronkan saldo, kuota, riwayat, & kunci paket secara cloud.
   3. Panel Direktori & Laporan Semua Akun di Admin Console (saldo tersedia,
      rata-rata skor 1-80, progres, filter pencarian, tambah saldo cepat, & CSV).
   4. Upgrade Engine Pembagian Soal Anti-Pengulangan >= 95% Antar Percobaan &
      Distribusi Merata Seluruh Rumpun (termasuk 28+ rumpun & variasi lintas rumpun).
   ============================================================================= */

(function initPrecisionUpgrades() {
    'use strict';

    if (window.__PRECISION_UPGRADES_LOADED__) return;
    window.__PRECISION_UPGRADES_LOADED__ = true;

    const STORAGE_KEY_AUTOLOGIN = 'pcat_autologin_session_v1';
    const STORAGE_KEY_DECK = 'pcat_question_deck_v1';

    /* =========================================================================
       UTILITAS UMUM & CLOUD HELPER
       ========================================================================= */
    function normalizeUsernameKey(name) {
        return String(name || '')
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '_')
            .replace(/^_+|_+$/g, '') || 'peserta';
    }

    function safeNotify(msg) {
        if (typeof window.showToast === 'function') {
            window.showToast(msg);
        }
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

    function secureShuffle(list) {
        const arr = [...list];
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(cryptoRandomFloat() * (i + 1));
            [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        return arr;
    }

    function escapeHtml(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    /* =========================================================================
       FITUR 2: AUTO-LOGIN & SINKRONISASI LINTAS PERANGKAT (HP <-> LAPTOP)
       ========================================================================= */
    const CrossDeviceSync = {
        getAutoLoginData() {
            try {
                return JSON.parse(localStorage.getItem(STORAGE_KEY_AUTOLOGIN) || 'null');
            } catch (e) {
                return null;
            }
        },

        saveAutoLoginData(profile) {
            try {
                if (!profile || !profile.username) {
                    localStorage.removeItem(STORAGE_KEY_AUTOLOGIN);
                    return;
                }
                localStorage.setItem(STORAGE_KEY_AUTOLOGIN, JSON.stringify({
                    username: profile.username,
                    region: profile.region || '',
                    target: profile.target || 'AKPOL / BINTARA POLRI',
                    isOwner: Boolean(profile.isOwner),
                    savedAt: Date.now()
                }));
            } catch (e) {}
        },

        clearAutoLoginData() {
            try {
                localStorage.removeItem(STORAGE_KEY_AUTOLOGIN);
            } catch (e) {}
        },

        async fetchCloudProfileByUsername(username) {
            const key = normalizeUsernameKey(username);
            let fbProfile = null;
            let supaProfile = null;

            // 1. Cek Firebase RTDB /user_profiles/<key>
            if (typeof FIREBASE_DB_URL !== 'undefined' && FIREBASE_DB_URL && !FIREBASE_DB_URL.includes('GANTI_')) {
                try {
                    const res = await fetch(`${FIREBASE_DB_URL}/user_profiles/${encodeURIComponent(key)}.json`);
                    if (res.ok) {
                        const data = await res.json();
                        if (data && typeof data === 'object' && data.username) {
                            fbProfile = data;
                        }
                    }
                } catch (e) {}
            }

            // 2. Cek Supabase device_accounts berdasarkan username (case-insensitive)
            if (typeof SUPABASE_URL !== 'undefined' && typeof getSupabaseHeaders === 'function') {
                try {
                    const res = await fetch(
                        `${SUPABASE_URL}/rest/v1/device_accounts?username=ilike.${encodeURIComponent(String(username).trim())}&order=updated_at.desc&limit=5`,
                        { headers: getSupabaseHeaders() }
                    );
                    if (res.ok) {
                        const rows = await res.json();
                        if (Array.isArray(rows) && rows.length > 0) {
                            // Ambil baris dengan saldo tertinggi / terbaru
                            supaProfile = rows.reduce((best, cur) => {
                                const bTime = new Date(best.updated_at || 0).getTime();
                                const cTime = new Date(cur.updated_at || 0).getTime();
                                return (Number(cur.balance || 0) > Number(best.balance || 0) || cTime > bTime) ? cur : best;
                            }, rows[0]);
                        }
                    }
                } catch (e) {}
            }

            if (!fbProfile && !supaProfile) return null;

            // Gabungkan data paling mutakhir antara Firebase & Supabase
            const fbTime = Number((fbProfile && fbProfile.updatedAt) || 0);
            const supaTime = supaProfile ? new Date(supaProfile.updated_at || 0).getTime() : 0;
            const latestBalance = supaTime >= fbTime
                ? Number((supaProfile && supaProfile.balance) ?? (fbProfile && fbProfile.balance) ?? 0)
                : Number((fbProfile && fbProfile.balance) ?? (supaProfile && supaProfile.balance) ?? 0);

            const fbQ = (fbProfile && fbProfile.quotas) || {};
            const supaQ = (supaProfile && supaProfile.quotas) || {};
            const demoConsumed = Boolean((fbProfile && fbProfile.demoConsumed) || (supaProfile && supaProfile.demo_consumed));

            const mergedQuotas = {
                demo: demoConsumed ? 0 : Math.max(Number(fbQ.demo || 0), Number(supaQ.demo || 0), 1),
                easy: supaTime >= fbTime ? Number(supaQ.easy ?? fbQ.easy ?? 0) : Number(fbQ.easy ?? supaQ.easy ?? 0),
                hard: supaTime >= fbTime ? Number(supaQ.hard ?? fbQ.hard ?? 0) : Number(fbQ.hard ?? supaQ.hard ?? 0),
                geo3: supaTime >= fbTime ? Number(supaQ.geo3 ?? fbQ.geo3 ?? 0) : Number(fbQ.geo3 ?? supaQ.geo3 ?? 0)
            };

            const mergedLockedPackets = Array.from(new Set([
                ...((fbProfile && Array.isArray(fbProfile.lockedPackets)) ? fbProfile.lockedPackets : []),
                ...((supaProfile && Array.isArray(supaProfile.locked_packets)) ? supaProfile.locked_packets : [])
            ]));

            return {
                username: (fbProfile && fbProfile.username) || (supaProfile && supaProfile.username) || username,
                region: (fbProfile && fbProfile.region) || (supaProfile && supaProfile.region) || '',
                target: (fbProfile && fbProfile.target) || (supaProfile && supaProfile.target_instansi) || 'AKPOL / BINTARA POLRI',
                balance: Math.max(0, latestBalance),
                quotas: mergedQuotas,
                demoConsumed,
                lockedPackets: mergedLockedPackets,
                testHistory: (fbProfile && Array.isArray(fbProfile.testHistory)) ? fbProfile.testHistory : [],
                deckState: (fbProfile && fbProfile.deckState) ? fbProfile.deckState : null,
                updatedAt: Math.max(fbTime, supaTime, Date.now())
            };
        },

        async pushCloudProfile(stateObj) {
            if (!stateObj || !stateObj.name || stateObj.isOwner) return;
            const key = normalizeUsernameKey(stateObj.name);
            const payload = {
                username: stateObj.name,
                region: stateObj.region || '',
                target: stateObj.target || 'AKPOL / BINTARA POLRI',
                balance: Number(stateObj.balance || 0),
                quotas: stateObj.quotas || { demo: 0, easy: 0, hard: 0, geo3: 0 },
                demoConsumed: Boolean(typeof deviceLock !== 'undefined' && deviceLock.demoConsumed),
                lockedPackets: (typeof deviceLock !== 'undefined' && Array.isArray(deviceLock.lockedPackets)) ? deviceLock.lockedPackets : [],
                testHistory: (typeof deviceLock !== 'undefined' && Array.isArray(deviceLock.testHistory)) ? deviceLock.testHistory.slice(-25) : [],
                deckState: QuestionEngine.loadDeckState(),
                lastDeviceId: (typeof deviceLock !== 'undefined' && deviceLock.deviceId) ? deviceLock.deviceId : 'DEV-WEB',
                updatedAt: Date.now()
            };

            // 1. Simpan ke Firebase /user_profiles/<key>
            if (typeof FIREBASE_DB_URL !== 'undefined' && FIREBASE_DB_URL && !FIREBASE_DB_URL.includes('GANTI_')) {
                try {
                    await fetch(`${FIREBASE_DB_URL}/user_profiles/${encodeURIComponent(key)}.json`, {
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

        unlockLandingFormForCrossDevice() {
            const nameInput = document.getElementById('reg-fullname');
            const regionSelect = document.getElementById('reg-region');
            const targetSelect = document.getElementById('reg-target');
            const notice = document.getElementById('device-bound-notice');

            if (nameInput) {
                nameInput.readOnly = false;
                nameInput.classList.remove('opacity-85', 'opacity-80', 'cursor-not-allowed');
                nameInput.focus();
                nameInput.select();
            }
            if (regionSelect) {
                regionSelect.disabled = false;
                regionSelect.classList.remove('opacity-80', 'cursor-not-allowed');
            }
            if (targetSelect) {
                targetSelect.disabled = false;
                targetSelect.classList.remove('opacity-80', 'cursor-not-allowed');
            }
            if (notice) notice.classList.add('hidden');
            safeNotify('Mode Lintas Device aktif: Masukkan username akun Anda untuk menyinkronkan saldo & riwayat.');
        },

        injectCrossDeviceControlsOnLanding() {
            const form = document.getElementById('registration-form');
            if (!form || document.getElementById('pcat-cross-device-bar')) return;

            const bar = document.createElement('div');
            bar.id = 'pcat-cross-device-bar';
            bar.className = 'flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EAE4DA] text-[11.5px]';
            bar.innerHTML = `
                <label class="inline-flex items-center gap-2 text-[#6E655D] cursor-pointer select-none">
                    <input type="checkbox" id="pcat-autologin-check" checked class="accent-[#B45309] w-3.5 h-3.5 rounded cursor-pointer">
                    <span>Aktifkan <strong class="text-[#1F1A17]">Auto-Login</strong> &amp; Sinkron Lintas Device</span>
                </label>
                <button type="button" id="btn-switch-cross-account" class="font-heading font-bold text-[#0F766E] hover:underline cursor-pointer">
                    Ganti / Buka Akun Device Lain
                </button>
            `;
            form.appendChild(bar);

            const switchBtn = document.getElementById('btn-switch-cross-account');
            if (switchBtn) {
                switchBtn.addEventListener('click', () => this.unlockLandingFormForCrossDevice());
            }
        },

        async performAutoLoginOnStartup() {
            // Cek parameter URL ?auto_user=NamaPeserta untuk transfer 1-klik HP -> Laptop
            const params = new URLSearchParams(window.location.search);
            const urlUser = (params.get('auto_user') || '').trim();
            const savedAuto = this.getAutoLoginData();

            const targetUsername = urlUser || (typeof userState !== 'undefined' && userState && userState.name) || (savedAuto && savedAuto.username);
            if (!targetUsername) return;

            // Jika sedang di landing tapi punya auto-login, langsung sinkron & masuk dashboard
            const cloudProf = await this.fetchCloudProfileByUsername(targetUsername);

            if (typeof userState !== 'undefined' && userState && !userState.isOwner) {
                if (cloudProf) {
                    userState.balance = Number(cloudProf.balance || 0);
                    userState.quotas = { ...cloudProf.quotas };
                    if (typeof deviceLock !== 'undefined') {
                        deviceLock.boundUsername = cloudProf.username;
                        deviceLock.boundRegion = cloudProf.region || userState.region;
                        deviceLock.boundTarget = cloudProf.target || userState.target;
                        deviceLock.boundBalance = userState.balance;
                        deviceLock.boundQuotas = { ...userState.quotas };
                        deviceLock.demoConsumed = Boolean(cloudProf.demoConsumed);
                        deviceLock.lockedPackets = Array.from(new Set([...(deviceLock.lockedPackets || []), ...(cloudProf.lockedPackets || [])]));
                        if (cloudProf.testHistory && cloudProf.testHistory.length > (deviceLock.testHistory || []).length) {
                            deviceLock.testHistory = cloudProf.testHistory;
                            deviceLock.lastEvaluation = cloudProf.testHistory[cloudProf.testHistory.length - 1] || deviceLock.lastEvaluation;
                        }
                        if (cloudProf.deckState) {
                            QuestionEngine.saveDeckState(cloudProf.deckState);
                        }
                        localStorage.setItem(STORAGE_KEY_DEVICE, JSON.stringify(deviceLock));
                    }
                    localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(userState));
                    if (typeof updateDashboardUI === 'function') updateDashboardUI();
                }
                return;
            }

            if ((urlUser || savedAuto) && !userState) {
                const useRegion = (cloudProf && cloudProf.region) || (savedAuto && savedAuto.region) || 'DKI Jakarta';
                const useTarget = (cloudProf && cloudProf.target) || (savedAuto && savedAuto.target) || 'AKPOL / BINTARA POLRI';
                const isOwner = Boolean(savedAuto && savedAuto.isOwner);

                window.userState = {
                    name: (cloudProf && cloudProf.username) || targetUsername,
                    region: useRegion,
                    target: useTarget,
                    isOwner,
                    balance: isOwner ? 999999999 : Number((cloudProf && cloudProf.balance) || (deviceLock && deviceLock.boundBalance) || 0),
                    quotas: isOwner
                        ? { demo: 999, easy: 999, hard: 999, geo3: 999 }
                        : ((cloudProf && cloudProf.quotas) || (deviceLock && deviceLock.boundQuotas) || { demo: 1, easy: 0, hard: 0, geo3: 0 })
                };

                if (typeof deviceLock !== 'undefined' && !isOwner) {
                    deviceLock.boundUsername = window.userState.name;
                    deviceLock.boundRegion = useRegion;
                    deviceLock.boundTarget = useTarget;
                    deviceLock.boundBalance = window.userState.balance;
                    deviceLock.boundQuotas = { ...window.userState.quotas };
                    deviceLock.demoConsumed = Boolean(cloudProf && cloudProf.demoConsumed);
                    if (cloudProf && Array.isArray(cloudProf.lockedPackets)) {
                        deviceLock.lockedPackets = Array.from(new Set([...(deviceLock.lockedPackets || []), ...cloudProf.lockedPackets]));
                    }
                    if (cloudProf && Array.isArray(cloudProf.testHistory) && cloudProf.testHistory.length > 0) {
                        deviceLock.testHistory = cloudProf.testHistory;
                        deviceLock.lastEvaluation = cloudProf.testHistory[cloudProf.testHistory.length - 1];
                    }
                    if (cloudProf && cloudProf.deckState) {
                        QuestionEngine.saveDeckState(cloudProf.deckState);
                    }
                    localStorage.setItem(STORAGE_KEY_DEVICE, JSON.stringify(deviceLock));
                }

                localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(window.userState));
                this.saveAutoLoginData({
                    username: window.userState.name,
                    region: useRegion,
                    target: useTarget,
                    isOwner
                });

                if (typeof switchView === 'function') switchView('dashboard');
                if (typeof updateDashboardUI === 'function') updateDashboardUI();
                safeNotify(`Auto-Login aktif! Selamat datang kembali, ${window.userState.name} (Saldo tersinkron).`);

                // Bersihkan query URL agar rapi
                if (urlUser && window.history && window.history.replaceState) {
                    window.history.replaceState({}, document.title, window.location.pathname);
                }
            }
        }
    };

    /* =========================================================================
       FITUR 4: UPGRADE ENGINE PEMBAGIAN SOAL ANTI-REPEAT >= 95% & FULL POOL
       - Menggunakan SEMUA rumpun yang ada (28+ polaDasar + seluruh custom upload)
       - Tidak lagi mengcopy Kolom 1-5 ke Kolom 6-10 (semua 10 kolom unik!)
       - Percobaan berikutnya menghindari 95%-100% rumpun dari percobaan sebelumnya
       - Menyertakan kolom variasi campuran lintas rumpun (Hybrid Mix)
       ========================================================================= */
    const QuestionEngine = {
        loadDeckState() {
            try {
                const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY_DECK) || 'null');
                return (parsed && typeof parsed === 'object') ? parsed : {
                    lastSessionKeys: {},
                    bagRemaining: {},
                    attemptCounter: 0
                };
            } catch (e) {
                return { lastSessionKeys: {}, bagRemaining: {}, attemptCounter: 0 };
            }
        },

        saveDeckState(state) {
            try {
                localStorage.setItem(STORAGE_KEY_DECK, JSON.stringify(state));
            } catch (e) {}
        },

        /**
         * Mengumpulkan SEMUA rumpun soal yang tersedia untuk suatu katalog tanpa ada yang tertimpa.
         */
        collectAllClusters(effectiveType) {
            const clusters = [];

            // 1. Kumpulkan semua rumpun gambar unggahan Admin untuk katalog ini
            const customList = (typeof customCatalogClusters !== 'undefined' && Array.isArray(customCatalogClusters[effectiveType]))
                ? customCatalogClusters[effectiveType]
                : [];
            customList.forEach((c, idx) => {
                if (c && Array.isArray(c.images) && c.images.length >= 5) {
                    clusters.push({
                        key: `custom_${effectiveType}_${c.id || idx}`,
                        isSvg: true,
                        source: 'custom',
                        items: c.images.slice(0, 5).map((src, i) => `<img src="${src}" alt="Stimulus ${i + 1}" draggable="false" />`)
                    });
                }
            });

            // 2. Kumpulkan seluruh bank soal bawaan (termasuk 28+ rumpun polaDasar di GitHub Anda!)
            if (typeof BANK_SOAL_KECERMATAN !== 'undefined') {
                if (effectiveType === 'easy' && Array.isArray(BANK_SOAL_KECERMATAN.mudah)) {
                    BANK_SOAL_KECERMATAN.mudah.forEach((row, idx) => {
                        if (Array.isArray(row) && row.length >= 5) {
                            clusters.push({
                                key: `mudah_${idx}`,
                                isSvg: false,
                                source: 'builtin',
                                items: row.slice(0, 5)
                            });
                        }
                    });
                } else if (effectiveType === 'hard' && Array.isArray(BANK_SOAL_KECERMATAN.sulit)) {
                    BANK_SOAL_KECERMATAN.sulit.forEach((row, idx) => {
                        if (Array.isArray(row) && row.length >= 5) {
                            clusters.push({
                                key: `sulit_${idx}`,
                                isSvg: false,
                                source: 'builtin',
                                items: row.slice(0, 5)
                            });
                        }
                    });
                    if (typeof sysSettings !== 'undefined' && Array.isArray(sysSettings.customGlyphs) && sysSettings.customGlyphs.length >= 5) {
                        for (let offset = 0; offset + 5 <= sysSettings.customGlyphs.length; offset += 5) {
                            clusters.push({
                                key: `glyph_custom_${offset}`,
                                isSvg: false,
                                source: 'custom',
                                items: sysSettings.customGlyphs.slice(offset, offset + 5)
                            });
                        }
                    }
                } else if (effectiveType === 'geo3' && Array.isArray(BANK_SOAL_KECERMATAN.polaDasar)) {
                    BANK_SOAL_KECERMATAN.polaDasar.forEach((rumpun, idx) => {
                        if (rumpun && Array.isArray(rumpun.simbol) && rumpun.simbol.length >= 5) {
                            clusters.push({
                                key: `pola_${rumpun.id || (idx + 1)}`,
                                isSvg: true,
                                source: 'builtin',
                                items: rumpun.simbol.slice(0, 5)
                            });
                        }
                    });
                }
            }

            return clusters;
        },

        /**
         * Membuat 1 kolom campuran lintas rumpun (Hybrid Cross-Rumpun) dari pool bertipe visual sama
         * agar variasi soal nyaris tak terbatas dan peserta wajib beradaptasi penuh.
         */
        buildHybridCrossCluster(pool, excludeItemSet) {
            if (!pool || pool.length === 0) return null;
            const visualGroup = pool.filter(c => c.isSvg === pool[0].isSvg);
            const shuffledClusters = secureShuffle(visualGroup.length >= 5 ? visualGroup : pool);
            const pickedItems = [];
            const usedSignatures = new Set(excludeItemSet || []);

            // Ambil maksimal 1 item dari masing-masing rumpun berbeda
            for (const cluster of shuffledClusters) {
                if (pickedItems.length >= 5) break;
                const candidates = secureShuffle(cluster.items);
                const fresh = candidates.find(it => !usedSignatures.has(it));
                if (fresh) {
                    pickedItems.push(fresh);
                    usedSignatures.add(fresh);
                }
            }

            // Fallback jika pool sangat kecil
            if (pickedItems.length < 5) {
                const flatAll = secureShuffle(shuffledClusters.flatMap(c => c.items));
                for (const it of flatAll) {
                    if (pickedItems.length >= 5) break;
                    if (!pickedItems.includes(it)) pickedItems.push(it);
                }
            }

            return {
                key: `hybrid_${Date.now()}_${Math.floor(cryptoRandomFloat() * 9999)}`,
                isSvg: Boolean(shuffledClusters[0] && shuffledClusters[0].isSvg),
                items: secureShuffle(pickedItems.slice(0, 5))
            };
        },

        /**
         * Menghasilkan 10 kolom unik untuk 1 sesi tes (anti-repeat >= 95% dari sesi sebelumnya,
         * semua rumpun keluar merata via Shuffle Bag, plus variasi lintas rumpun).
         */
        generateVaried10Columns(typeKey, packetId, isPreviewOnly = false) {
            const deck = this.loadDeckState();
            const deckBucket = typeKey || 'geo3';
            const prevUsedSet = new Set((deck.lastSessionKeys && deck.lastSessionKeys[deckBucket]) || []);

            const columnSets = [];
            const chosenKeysThisSession = [];
            const usedInThisSession = new Set();

            // Helper ambil 1 rumpun segar dari pool tertentu menggunakan Shuffle Bag + Anti-Repeat
            const pickFreshFromType = (effType, allowHybrid = false) => {
                const allClusters = this.collectAllClusters(effType);
                if (allClusters.length === 0) {
                    return { isSvg: false, items: ['A', 'B', 'C', 'D', 'E'] };
                }

                // Jika diminta variasi lintas rumpun (Hybrid Cross-Rumpun) & pool punya >= 5 rumpun
                if (allowHybrid && allClusters.length >= 5) {
                    const freshPool = allClusters.filter(c => !prevUsedSet.has(c.key));
                    const hybridSource = freshPool.length >= 5 ? freshPool : allClusters;
                    const hybrid = this.buildHybridCrossCluster(hybridSource);
                    if (hybrid && hybrid.items.length === 5) {
                        chosenKeysThisSession.push(hybrid.key);
                        return { isSvg: hybrid.isSvg, items: hybrid.items };
                    }
                }

                // Siapkan Shuffle Bag agar 100% rumpun (misal seluruh 28 rumpun) pasti keluar merata
                const bagKey = `bag_${effType}`;
                let bag = Array.isArray(deck.bagRemaining && deck.bagRemaining[bagKey]) ? [...deck.bagRemaining[bagKey]] : [];
                const validKeys = new Set(allClusters.map(c => c.key));
                bag = bag.filter(k => validKeys.has(k));

                if (bag.length === 0) {
                    // Refill bag: utamakan rumpun yang TIDAK keluar di sesi sebelumnya (Anti-Repeat 95%+)
                    const notInPrev = secureShuffle(allClusters.filter(c => !prevUsedSet.has(c.key)).map(c => c.key));
                    const inPrev = secureShuffle(allClusters.filter(c => prevUsedSet.has(c.key)).map(c => c.key));
                    bag = [...notInPrev, ...inPrev];
                }

                // Cari kandidat pertama yang belum dipakai di sesi ini dan bukan dari sesi sebelumnya
                let pickIdx = bag.findIndex(k => !usedInThisSession.has(k) && !prevUsedSet.has(k));
                if (pickIdx === -1) {
                    pickIdx = bag.findIndex(k => !usedInThisSession.has(k));
                }

                let selectedCluster = null;
                if (pickIdx !== -1) {
                    const pickedKey = bag.splice(pickIdx, 1)[0];
                    selectedCluster = allClusters.find(c => c.key === pickedKey);
                } else {
                    // Jika total rumpun < 10, buat variasi lintas rumpun (Hybrid) agar tidak mengulang mentah!
                    const hybrid = this.buildHybridCrossCluster(allClusters);
                    if (hybrid) {
                        chosenKeysThisSession.push(hybrid.key);
                        return { isSvg: hybrid.isSvg, items: hybrid.items };
                    }
                    selectedCluster = allClusters[Math.floor(cryptoRandomFloat() * allClusters.length)];
                }

                deck.bagRemaining = deck.bagRemaining || {};
                deck.bagRemaining[bagKey] = bag;

                if (selectedCluster) {
                    usedInThisSession.add(selectedCluster.key);
                    chosenKeysThisSession.push(selectedCluster.key);
                    return {
                        isSvg: selectedCluster.isSvg,
                        items: secureShuffle(selectedCluster.items)
                    };
                }

                return { isSvg: false, items: ['I', 'l', '1', '|', '!'] };
            };

            // Susun 10 kolom PENUH yang semuanya berbeda satu sama lain!
            for (let col = 0; col < 10; col++) {
                let effType = typeKey;
                if (typeKey === 'demo') {
                    // Demo: 3 Easy, 3 Hard, 4 Geo3 secara acak bervariasi
                    const demoPattern = ['easy', 'hard', 'geo3', 'easy', 'geo3', 'hard', 'geo3', 'easy', 'hard', 'geo3'];
                    effType = demoPattern[col];
                }

                // Pada kolom 3, 6, 9 (indeks 2, 5, 8) di geo3 atau ketika pool < 10, sisipkan variasi lintas rumpun!
                const useHybrid = (effType === 'geo3' && (col === 2 || col === 6 || col === 9));
                columnSets.push(pickFreshFromType(effType, useHybrid));
            }

            if (!isPreviewOnly) {
                deck.lastSessionKeys = deck.lastSessionKeys || {};
                deck.lastSessionKeys[deckBucket] = chosenKeysThisSession;
                deck.attemptCounter = Number(deck.attemptCounter || 0) + 1;
                this.saveDeckState(deck);
            }

            return columnSets;
        }
    };

    /* =========================================================================
       FITUR 1: HALAMAN TUTORIAL INTERAKTIF + COUNTDOWN 20 DETIK SEBELUM TES
       ========================================================================= */
    const PreExamTutorial = {
        timerId: null,
        timeLeft: 20,
        pendingTypeKey: null,
        practiceMissingIdx: 0,
        practiceDone: false,

        getTutorialConfig(typeKey) {
            const configs = {
                demo: {
                    badge: 'TUTORIAL PAKET DEMO • KOMBINASI',
                    title: 'Persiapan Simulasi Paket Demo (Kombinasi)',
                    subtitle: 'Paket ini menggabungkan karakter kembar, glif simbol sulit, dan pola geometris berputar.',
                    tips: [
                        'Hafalkan 5 kunci acuan (A–E) selama 3 detik pertama di tiap kolom dengan teknik Chunking (3 kiri + 2 kanan).',
                        'Cari 1 simbol yang HILANG dari 4 kotak stimulus di bawahnya, lalu tekan tombol atau keyboard A–E secepat mungkin.',
                        'Perhatikan perubahan tipe soal antar kolom (alfanumerik -> glif -> gambar pola) agar mata cepat beradaptasi.'
                    ]
                },
                easy: {
                    badge: 'TUTORIAL LEVEL 1 • SIMBOL & KARAKTER KEMBAR',
                    title: 'Persiapan Level 1: Simbol & Karakter Kembar',
                    subtitle: 'Fokus pada diskriminasi karakter yang hampir serupa seperti I / l / 1 atau 0 / O / Q.',
                    tips: [
                        'Perhatikan detail kecil (garis bawah, titik, atau lengkungan) pada tiap huruf/angka acuan A–E.',
                        'Gunakan jari kiri di tombol keyboard A, B, C dan jari kanan di D, E untuk kecepatan respon di bawah 1 detik.',
                        'Jangan panik jika ada sedikit kemiringan karakter — kunci akurasi >= 94% pada 3 kolom awal.'
                    ]
                },
                hard: {
                    badge: 'TUTORIAL LEVEL 2 • SIMBOL SULIT & GLIF',
                    title: 'Persiapan Level 2: Simbol Sulit & Glif Padat',
                    subtitle: 'Melatih ketajaman persepsi pada simbol Yunani, operator logika, dan glif berdensitas tinggi.',
                    tips: [
                        'Beri nama singkat di kepala untuk tiap glif asing (misal: "trisula", "tapal kuda", "sigma") agar memori kerja lebih cepat.',
                        'Pindai 4 stimulus secara menyeluruh (pola eliminasi cepat), jangan terpaku pada 1 kotak terlalu lama.',
                        'Saat pergantian kolom, pejamkan mata 1 detik (Micro Blink Reset) agar mata tidak lelah di kolom 6–10.'
                    ]
                },
                geo3: {
                    badge: 'TUTORIAL LEVEL 3 • MULTI-POLA KOMPLEKS (ROTASI & CERMIN)',
                    title: 'Persiapan Level 3: Integrasi Multi-Pola Kompleks',
                    subtitle: 'Setiap gambar stimulus dapat diputar 90°/180°/270° dan dicerminkan secara optik!',
                    tips: [
                        'Jangan menghafal arah atas-bawah gambar! Hafalkan CIRI INTI (bentuk pusat, jumlah lubang, atau tekstur arsir/titik).',
                        'Setiap percobaan memakai kombinasi rumpun baru (>= 95% berbeda dari sesi sebelumnya) sehingga Anda wajib fokus penuh.',
                        'Gunakan 20 detik ini untuk mencoba 1 soal pemanasan di sebelah kanan sebelum waktu ujian asli dimulai.'
                    ]
                }
            };
            return configs[typeKey] || configs.demo;
        },

        ensureModalDOM() {
            if (document.getElementById('pcat-tutorial-overlay')) return;
            const el = document.createElement('div');
            el.id = 'pcat-tutorial-overlay';
            el.className = 'hidden fixed inset-0 z-[85] bg-[#1E1916]/90 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto';
            el.innerHTML = `
                <div class="bg-[#F9F7F3] border-2 border-[#B45309]/50 rounded-3xl max-w-4xl w-full p-5 sm:p-7 shadow-2xl space-y-5 my-auto fade-in">
                    <!-- Header Tutorial & Countdown 20 Detik -->
                    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#EAE4DA] pb-4">
                        <div class="space-y-1">
                            <span id="tut-badge" class="inline-block px-3 py-1 rounded-full bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] font-mono-code text-[10.5px] font-bold">
                                TUTORIAL SEBELUM MULAI TES
                            </span>
                            <h2 id="tut-title" class="font-heading text-lg sm:text-xl font-extrabold text-[#1F1A17]">Persiapan Simulasi CAT</h2>
                            <p id="tut-subtitle" class="text-xs text-[#6E655D]">Pelajari cara kerja paket soal ini selama 20 detik sebelum ujian dimulai.</p>
                        </div>

                        <div class="flex items-center gap-3 bg-[#1E1916] text-white px-4 py-2.5 rounded-2xl shrink-0 self-start sm:self-center">
                            <div class="text-right">
                                <div class="text-[9.5px] font-mono-code uppercase text-amber-300">Mulai Otomatis</div>
                                <div class="text-[11px] text-stone-300">Tutorial 20 Detik</div>
                            </div>
                            <div id="tut-countdown-num" class="w-12 h-12 rounded-xl bg-[#B45309] text-white font-mono-code font-extrabold text-2xl flex items-center justify-center shadow-inner">
                                20
                            </div>
                        </div>
                    </div>

                    <!-- Progress Bar 20 Detik -->
                    <div class="w-full h-2 rounded-full bg-[#EAE4DA] overflow-hidden">
                        <div id="tut-progress-bar" class="h-full bg-gradient-to-r from-[#B45309] to-[#F59E0B] transition-all duration-1000 ease-linear" style="width: 100%"></div>
                    </div>

                    <!-- Isi 2 Kolom: Panduan Paket & Simulasi Pemanasan Interaktif -->
                    <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                        <div class="lg:col-span-5 bg-white border border-[#EAE4DA] rounded-2xl p-4 sm:p-5 space-y-3">
                            <div class="font-heading font-bold text-sm text-[#1F1A17] flex items-center gap-2">
                                <span class="w-6 h-6 rounded-lg bg-[#1E1916] text-[#FBBF24] font-mono-code text-xs flex items-center justify-center">i</span>
                                <span>Panduan &amp; Strategi Paket Ini</span>
                            </div>
                            <ul id="tut-tips-list" class="space-y-2.5 text-xs text-[#6E655D] leading-relaxed list-disc pl-4"></ul>
                            <div class="p-3 rounded-xl bg-[#FAF8F4] border border-[#EAE4DA] text-[11px] text-[#1F1A17]">
                                <strong>Kontrol Cepat:</strong> Gunakan tombol <strong>A, B, C, D, E</strong> di keyboard atau ketuk langsung di layar.
                            </div>
                        </div>

                        <div class="lg:col-span-7 bg-white border border-[#EAE4DA] rounded-2xl p-4 sm:p-5 space-y-4">
                            <div class="flex items-center justify-between gap-2">
                                <span class="text-[10.5px] font-mono-code font-bold uppercase text-[#0F766E]">LATIHAN PEMANASAN (TIDAK MEMENGARUHI SKOR)</span>
                                <button type="button" id="tut-refresh-sample-btn" class="text-[11px] font-bold text-[#B45309] hover:underline cursor-pointer">Acak Contoh</button>
                            </div>

                            <!-- Kunci Acuan A - E -->
                            <div class="p-3 rounded-xl bg-[#FAF8F4] border border-[#EAE4DA]">
                                <div class="text-[10px] font-mono-code text-[#6E655D] mb-2 text-center">KUNCI ACUAN (A – E)</div>
                                <div id="tut-ref-grid" class="grid grid-cols-5 gap-2 max-w-md mx-auto"></div>
                            </div>

                            <!-- 4 Stimulus Terputar -->
                            <div class="space-y-2">
                                <div class="text-[11px] font-semibold text-center text-[#1F1A17]">
                                    Coba pilih huruf (A–E) yang <strong class="text-[#B45309] underline">HILANG</strong> di bawah ini:
                                </div>
                                <div id="tut-stim-grid" class="grid grid-cols-4 gap-2 max-w-xs mx-auto"></div>
                            </div>

                            <!-- Tombol Coba Jawab A - E -->
                            <div class="grid grid-cols-5 gap-2 max-w-sm mx-auto" id="tut-practice-btns">
                                ${['A', 'B', 'C', 'D', 'E'].map((lbl, idx) => `
                                    <button type="button" data-tut-idx="${idx}" class="tut-ans-btn py-2 rounded-xl bg-[#FAF8F4] hover:bg-[#FEF3C7] border-2 border-[#D6CCBE] hover:border-[#B45309] font-heading font-extrabold text-sm text-[#1F1A17] transition cursor-pointer">${lbl}</button>
                                `).join('')}
                            </div>

                            <div id="tut-practice-feedback" class="text-center text-xs text-[#6E655D] min-h-[18px]">
                                Ketuk A, B, C, D, atau E untuk mencoba pemanasan sebelum waktu habis.
                            </div>
                        </div>
                    </div>

                    <!-- Footer Aksi -->
                    <div class="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#EAE4DA]">
                        <button type="button" id="tut-cancel-btn" class="px-4 py-2.5 rounded-xl border border-[#D6CCBE] bg-white hover:bg-[#FAF8F4] text-xs font-heading font-bold text-[#6E655D] cursor-pointer">
                            ← Batal (Kuota Aman)
                        </button>
                        <button type="button" id="tut-start-now-btn" class="btn-amber px-6 py-2.5 rounded-xl text-xs sm:text-sm font-heading font-bold shadow-md cursor-pointer">
                            Saya Paham, Mulai Tes Sekarang →
                        </button>
                    </div>
                </div>
            `;
            document.body.appendChild(el);

            document.getElementById('tut-cancel-btn').addEventListener('click', () => this.cancel());
            document.getElementById('tut-start-now-btn').addEventListener('click', () => this.finishAndLaunch());
            document.getElementById('tut-refresh-sample-btn').addEventListener('click', () => this.renderPracticeQuestion());

            document.querySelectorAll('.tut-ans-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    const idx = Number(btn.getAttribute('data-tut-idx'));
                    this.checkPracticeAnswer(idx);
                });
            });
        },

        renderPracticeQuestion() {
            const typeKey = this.pendingTypeKey || 'demo';
            const sampleSets = QuestionEngine.generateVaried10Columns(typeKey, Math.floor(cryptoRandomFloat() * 140) + 1, true);
            const colSet = sampleSets[0];
            const labels = ['A', 'B', 'C', 'D', 'E'];

            const refGrid = document.getElementById('tut-ref-grid');
            if (refGrid) {
                refGrid.innerHTML = colSet.items.map((item, idx) => `
                    <div class="flex flex-col items-center">
                        <div class="w-11 h-11 sm:w-13 sm:h-13 ${colSet.isSvg ? 'svg-geo-box' : 'bg-white border-2 border-[#1E1916] rounded-xl flex items-center justify-center font-mono-code text-xl font-bold text-[#1F1A17]'}">
                            ${item}
                        </div>
                        <span class="mt-1 w-5 h-4 rounded bg-[#1E1916] text-white font-heading font-bold text-[10px] flex items-center justify-center">${labels[idx]}</span>
                    </div>
                `).join('');
            }

            const missingIdx = Math.floor(cryptoRandomFloat() * 5);
            this.practiceMissingIdx = missingIdx;
            const shown = secureShuffle([0, 1, 2, 3, 4].filter(i => i !== missingIdx));
            const angles = [0, 90, 180, 270];

            const stimGrid = document.getElementById('tut-stim-grid');
            if (stimGrid) {
                stimGrid.innerHTML = shown.map(idx => {
                    const deg = angles[Math.floor(cryptoRandomFloat() * angles.length)];
                    const mir = cryptoRandomFloat() > 0.5 ? 'scaleX(-1)' : 'scaleX(1)';
                    const tf = colSet.isSvg
                        ? `transform: rotate(${deg}deg) ${mir};`
                        : `transform: rotate(${cryptoRandomFloat() > 0.6 ? (cryptoRandomFloat() > 0.5 ? 12 : -12) : 0}deg);`;
                    return `
                        <div class="aspect-square ${colSet.isSvg ? 'svg-geo-box' : 'bg-[#FAF8F4] border-2 border-[#D6CCBE] rounded-xl flex items-center justify-center font-mono-code text-xl font-bold text-[#1F1A17]'}">
                            <div class="w-full h-full flex items-center justify-center" style="${tf}">
                                ${colSet.items[idx]}
                            </div>
                        </div>
                    `;
                }).join('');
            }

            const fb = document.getElementById('tut-practice-feedback');
            if (fb) fb.textContent = 'Ketuk A, B, C, D, atau E untuk mencoba pemanasan sebelum waktu habis.';
        },

        checkPracticeAnswer(chosenIdx) {
            const labels = ['A', 'B', 'C', 'D', 'E'];
            const fb = document.getElementById('tut-practice-feedback');
            if (!fb) return;
            if (chosenIdx === this.practiceMissingIdx) {
                fb.innerHTML = `<span class="text-emerald-700 font-bold">Tepat! Opsi ${labels[chosenIdx]} memang yang hilang.</span> Memuat contoh baru...`;
                setTimeout(() => this.renderPracticeQuestion(), 650);
            } else {
                fb.innerHTML = `<span class="text-red-600 font-bold">Belum tepat (${labels[chosenIdx]}).</span> Coba perhatikan kembali — yang hilang adalah <strong>${labels[this.practiceMissingIdx]}</strong>.`;
            }
        },

        open(typeKey, onReadyCallback) {
            this.ensureModalDOM();
            this.pendingTypeKey = typeKey;
            this._onReady = onReadyCallback;
            this.timeLeft = 20;

            const cfg = this.getTutorialConfig(typeKey);
            document.getElementById('tut-badge').textContent = cfg.badge;
            document.getElementById('tut-title').textContent = cfg.title;
            document.getElementById('tut-subtitle').textContent = cfg.subtitle;
            document.getElementById('tut-tips-list').innerHTML = cfg.tips.map(t => `<li>${escapeHtml(t)}</li>`).join('');

            this.renderPracticeQuestion();
            this.updateCountdownUI();

            const overlay = document.getElementById('pcat-tutorial-overlay');
            overlay.classList.remove('hidden');

            clearInterval(this.timerId);
            this.timerId = setInterval(() => {
                this.timeLeft -= 1;
                this.updateCountdownUI();
                if (this.timeLeft <= 0) {
                    this.finishAndLaunch();
                }
            }, 1000);
        },

        updateCountdownUI() {
            const numEl = document.getElementById('tut-countdown-num');
            const barEl = document.getElementById('tut-progress-bar');
            if (numEl) numEl.textContent = String(Math.max(0, this.timeLeft));
            if (barEl) barEl.style.width = `${Math.max(0, (this.timeLeft / 20) * 100)}%`;
        },

        cancel() {
            clearInterval(this.timerId);
            this.timerId = null;
            this._onReady = null;
            const overlay = document.getElementById('pcat-tutorial-overlay');
            if (overlay) overlay.classList.add('hidden');
            safeNotify('Tutorial dibatalkan. Kuota latihan Anda tetap aman.');
        },

        finishAndLaunch() {
            clearInterval(this.timerId);
            this.timerId = null;
            const overlay = document.getElementById('pcat-tutorial-overlay');
            if (overlay) overlay.classList.add('hidden');
            const cb = this._onReady;
            this._onReady = null;
            if (typeof cb === 'function') cb();
        }
    };

    /* =========================================================================
       FITUR 3: ADMIN PANEL — DIREKTORI, SALDO & RATA-RATA SKOR SEMUA AKUN
       ========================================================================= */
    const AdminAccountsManager = {
        accountsCache: [],
        searchQuery: '',
        sortBy: 'balance_desc',

        async fetchAllAccountsReport() {
            const map = new Map();

            const ensureEntry = (rawName) => {
                const clean = String(rawName || '').trim();
                if (!clean) return null;
                const key = normalizeUsernameKey(clean);
                if (!map.has(key)) {
                    map.set(key, {
                        key,
                        username: clean,
                        region: '-',
                        target: '-',
                        balance: 0,
                        quotas: { demo: 0, easy: 0, hard: 0, geo3: 0 },
                        scores: [],
                        avgRtList: [],
                        deviceIds: new Set(),
                        updatedAt: 0
                    });
                }
                return map.get(key);
            };

            // 1. Ambil dari Supabase device_accounts (Saldo & Kuota)
            if (typeof SUPABASE_URL !== 'undefined' && typeof getSupabaseHeaders === 'function') {
                try {
                    const res = await fetch(
                        `${SUPABASE_URL}/rest/v1/device_accounts?select=*&order=updated_at.desc&limit=200`,
                        { headers: getSupabaseHeaders() }
                    );
                    if (res.ok) {
                        const rows = await res.json();
                        if (Array.isArray(rows)) {
                            rows.forEach(r => {
                                const acc = ensureEntry(r.username);
                                if (!acc) return;
                                acc.region = r.region || acc.region;
                                acc.target = r.target_instansi || acc.target;
                                const ts = new Date(r.updated_at || 0).getTime();
                                if (ts >= acc.updatedAt || Number(r.balance || 0) > acc.balance) {
                                    acc.balance = Math.max(acc.balance, Number(r.balance || 0));
                                    if (r.quotas && typeof r.quotas === 'object') acc.quotas = { ...r.quotas };
                                    acc.updatedAt = Math.max(acc.updatedAt, ts);
                                }
                                if (r.device_id) acc.deviceIds.add(r.device_id);
                            });
                        }
                    }
                } catch (e) {}

                // 2. Ambil skor ujian dari Supabase leaderboard_scores (untuk rata-rata skor akurat)
                try {
                    const res = await fetch(
                        `${SUPABASE_URL}/rest/v1/leaderboard_scores?select=username,region,target_instansi,score_80,avg_rt,device_id&limit=500`,
                        { headers: getSupabaseHeaders() }
                    );
                    if (res.ok) {
                        const rows = await res.json();
                        if (Array.isArray(rows)) {
                            rows.forEach(r => {
                                const acc = ensureEntry(r.username);
                                if (!acc) return;
                                if (r.region && acc.region === '-') acc.region = r.region;
                                if (r.target_instansi && acc.target === '-') acc.target = r.target_instansi;
                                if (Number(r.score_80) > 0) acc.scores.push(Number(r.score_80));
                                if (Number(r.avg_rt) > 0) acc.avgRtList.push(Number(r.avg_rt));
                                if (r.device_id) acc.deviceIds.add(r.device_id);
                            });
                        }
                    }
                } catch (e) {}
            }

            // 3. Ambil dari Firebase /user_profiles.json (Cross-device profiles)
            if (typeof FIREBASE_DB_URL !== 'undefined' && FIREBASE_DB_URL && !FIREBASE_DB_URL.includes('GANTI_')) {
                try {
                    const res = await fetch(`${FIREBASE_DB_URL}/user_profiles.json`);
                    if (res.ok) {
                        const data = await res.json();
                        if (data && typeof data === 'object') {
                            Object.values(data).forEach(p => {
                                if (!p || !p.username) return;
                                const acc = ensureEntry(p.username);
                                if (!acc) return;
                                acc.region = p.region || acc.region;
                                acc.target = p.target || acc.target;
                                if (Number(p.updatedAt || 0) >= acc.updatedAt) {
                                    acc.balance = Number(p.balance ?? acc.balance);
                                    if (p.quotas) acc.quotas = { ...p.quotas };
                                    acc.updatedAt = Number(p.updatedAt || acc.updatedAt);
                                }
                                if (Array.isArray(p.testHistory) && acc.scores.length === 0) {
                                    p.testHistory.forEach(h => {
                                        if (Number(h.finalScore80) > 0) acc.scores.push(Number(h.finalScore80));
                                        if (Number(h.avgRt) > 0) acc.avgRtList.push(Number(h.avgRt));
                                    });
                                }
                                if (p.lastDeviceId) acc.deviceIds.add(p.lastDeviceId);
                            });
                        }
                    }
                } catch (e) {}
            }

            // 4. Gabungkan dengan log lokal & akun aktif perangkat ini
            if (typeof participantLogs !== 'undefined' && Array.isArray(participantLogs)) {
                participantLogs.forEach(p => {
                    if (!p || p.isOwner || !p.name) return;
                    const acc = ensureEntry(p.name);
                    if (!acc) return;
                    if (p.region && acc.region === '-') acc.region = p.region;
                    if (p.target && acc.target === '-') acc.target = p.target;
                    if (typeof p.balance === 'number' && p.balance > acc.balance) acc.balance = p.balance;
                    if (Number(p.score80) > 0 && acc.scores.length === 0) acc.scores.push(Number(p.score80));
                    if (Number(p.avgRt) > 0 && acc.avgRtList.length === 0) acc.avgRtList.push(Number(p.avgRt));
                });
            }

            if (typeof deviceLock !== 'undefined' && deviceLock.boundUsername) {
                const acc = ensureEntry(deviceLock.boundUsername);
                if (acc) {
                    acc.region = deviceLock.boundRegion || acc.region;
                    acc.target = deviceLock.boundTarget || acc.target;
                    acc.balance = Math.max(acc.balance, Number(deviceLock.boundBalance || 0));
                    if (deviceLock.boundQuotas) acc.quotas = { ...deviceLock.boundQuotas };
                    if (Array.isArray(deviceLock.testHistory) && acc.scores.length === 0) {
                        deviceLock.testHistory.forEach(h => {
                            if (Number(h.finalScore80) > 0) acc.scores.push(Number(h.finalScore80));
                            if (Number(h.avgRt) > 0) acc.avgRtList.push(Number(h.avgRt));
                        });
                    }
                }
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

            this.renderPanel();
        },

        ensureAdminPanelDOM() {
            const adminDash = document.getElementById('admin-dashboard-content');
            if (!adminDash || document.getElementById('pcat-admin-accounts-panel')) return;

            const panel = document.createElement('div');
            panel.id = 'pcat-admin-accounts-panel';
            panel.className = 'p-5 rounded-2xl bg-white border-2 border-[#B45309]/40 space-y-4 shadow-xs';
            panel.innerHTML = `
                <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#EAE4DA] pb-3">
                    <div>
                        <span class="text-[10px] font-mono-code font-bold uppercase text-[#B45309]">REPORTING &amp; ACCOUNT DIRECTORY</span>
                        <h4 class="font-heading font-bold text-base text-[#1F1A17]">Direktori Semua Akun Peserta (Saldo, Rata-Rata Skor &amp; Top-Up Cepat)</h4>
                        <p class="text-[11.5px] text-[#6E655D]">Pantau saldo tersedia, perkembangan rata-rata skor (1–80), dan tambah saldo peserta tertentu dengan 1 klik.</p>
                    </div>
                    <div class="flex flex-wrap gap-2 shrink-0">
                        <button type="button" id="adm-acc-sync-btn" class="px-3.5 py-2 rounded-xl bg-[#1E1916] hover:bg-[#332B26] text-[#FDE68A] text-xs font-heading font-bold cursor-pointer transition">
                            ↻ Sinkron Akun Cloud
                        </button>
                        <button type="button" id="adm-acc-csv-btn" class="px-3.5 py-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-heading font-bold cursor-pointer transition">
                            Unduh Laporan CSV
                        </button>
                    </div>
                </div>

                <!-- Ringkasan KPI Direktori Akun -->
                <div class="grid grid-cols-2 sm:grid-cols-4 gap-3" id="adm-acc-kpi-row"></div>

                <!-- Pencarian & Urutkan -->
                <div class="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                    <div class="sm:col-span-8">
                        <input type="text" id="adm-acc-search" placeholder="Cari nama peserta atau asal wilayah..." class="w-full px-3.5 py-2 rounded-xl bg-[#FAF8F4] border border-[#D6CCBE] text-xs text-[#1F1A17] focus:bg-white focus:border-[#B45309] focus:outline-none">
                    </div>
                    <div class="sm:col-span-4">
                        <select id="adm-acc-sort" class="w-full px-3 py-2 rounded-xl bg-[#FAF8F4] border border-[#D6CCBE] text-xs font-semibold text-[#1F1A17] focus:outline-none focus:border-[#B45309]">
                            <option value="balance_desc">Urut: Saldo Tertinggi</option>
                            <option value="avg_desc">Urut: Rata-Rata Skor Tertinggi</option>
                            <option value="sessions_desc">Urut: Paling Aktif Berlatih</option>
                            <option value="name_asc">Urut: Nama (A–Z)</option>
                        </select>
                    </div>
                </div>

                <!-- Tabel Akun -->
                <div class="overflow-x-auto border border-[#EAE4DA] rounded-xl max-h-[340px] overflow-y-auto">
                    <table class="w-full text-left border-collapse">
                        <thead class="sticky top-0 bg-[#FAF8F4] z-10">
                            <tr class="border-b border-[#EAE4DA] text-[10.5px] font-mono-code uppercase text-[#6E655D]">
                                <th class="py-2.5 px-3">Peserta &amp; Wilayah</th>
                                <th class="py-2.5 px-3 text-right">Saldo Tersedia</th>
                                <th class="py-2.5 px-3 text-center">Sesi</th>
                                <th class="py-2.5 px-3 text-right">Rata-Rata (1–80)</th>
                                <th class="py-2.5 px-3 text-right">Tambah Saldo Cepat</th>
                            </tr>
                        </thead>
                        <tbody id="adm-acc-tbody" class="text-xs divide-y divide-[#EAE4DA] bg-white"></tbody>
                    </table>
                </div>
            `;

            // Sisipkan tepat setelah kartu statistik pertama di Admin Dashboard
            const firstChild = adminDash.children[1] || adminDash.firstChild;
            adminDash.insertBefore(panel, firstChild);

            document.getElementById('adm-acc-sync-btn').addEventListener('click', () => {
                safeNotify('Menyinkronkan seluruh akun peserta dari cloud...');
                this.fetchAllAccountsReport();
            });
            document.getElementById('adm-acc-csv-btn').addEventListener('click', () => this.exportCSV());
            document.getElementById('adm-acc-search').addEventListener('input', (e) => {
                this.searchQuery = (e.target.value || '').trim().toLowerCase();
                this.renderPanel();
            });
            document.getElementById('adm-acc-sort').addEventListener('change', (e) => {
                this.sortBy = e.target.value;
                this.renderPanel();
            });
        },

        renderPanel() {
            this.ensureAdminPanelDOM();
            const kpiRow = document.getElementById('adm-acc-kpi-row');
            const tbody = document.getElementById('adm-acc-tbody');
            if (!kpiRow || !tbody) return;

            const all = this.accountsCache || [];
            const totalBalance = all.reduce((s, a) => s + Number(a.balance || 0), 0);
            const activeScorers = all.filter(a => a.sessionsCount > 0);
            const globalAvg = activeScorers.length > 0
                ? (activeScorers.reduce((s, a) => s + a.avgScore, 0) / activeScorers.length).toFixed(1)
                : '0.0';
            const totalSessions = all.reduce((s, a) => s + a.sessionsCount, 0);

            kpiRow.innerHTML = `
                <div class="p-3 rounded-xl bg-[#FAF8F4] border border-[#EAE4DA]">
                    <div class="text-[10px] font-mono-code text-[#6E655D]">TOTAL AKUN</div>
                    <div class="font-heading font-extrabold text-lg text-[#1F1A17] mt-0.5">${all.length}</div>
                </div>
                <div class="p-3 rounded-xl bg-[#FAF8F4] border border-[#EAE4DA]">
                    <div class="text-[10px] font-mono-code text-[#6E655D]">TOTAL SALDO AKUN</div>
                    <div class="font-mono-code font-extrabold text-sm sm:text-base text-[#0F766E] mt-1">Rp ${totalBalance.toLocaleString('id-ID')}</div>
                </div>
                <div class="p-3 rounded-xl bg-[#FAF8F4] border border-[#EAE4DA]">
                    <div class="text-[10px] font-mono-code text-[#6E655D]">RERATA SKOR GLOBAL</div>
                    <div class="font-heading font-extrabold text-lg text-[#B45309] mt-0.5">${globalAvg} / 80</div>
                </div>
                <div class="p-3 rounded-xl bg-[#FAF8F4] border border-[#EAE4DA]">
                    <div class="text-[10px] font-mono-code text-[#6E655D]">TOTAL SESI LATIHAN</div>
                    <div class="font-heading font-extrabold text-lg text-[#1F1A17] mt-0.5">${totalSessions}</div>
                </div>
            `;

            let list = all.filter(a => {
                if (!this.searchQuery) return true;
                return a.username.toLowerCase().includes(this.searchQuery) ||
                    (a.region || '').toLowerCase().includes(this.searchQuery);
            });

            if (this.sortBy === 'balance_desc') list.sort((a, b) => b.balance - a.balance);
            else if (this.sortBy === 'avg_desc') list.sort((a, b) => b.avgScore - a.avgScore);
            else if (this.sortBy === 'sessions_desc') list.sort((a, b) => b.sessionsCount - a.sessionsCount);
            else if (this.sortBy === 'name_asc') list.sort((a, b) => a.username.localeCompare(b.username));

            if (list.length === 0) {
                tbody.innerHTML = `<tr><td colspan="5" class="py-5 text-center text-[#6E655D]">Belum ada akun peserta yang cocok. Klik "Sinkron Akun Cloud".</td></tr>`;
                return;
            }

            tbody.innerHTML = list.map(acc => {
                const safeUserAttr = escapeHtml(acc.username).replace(/'/g, '&#39;');
                const avgBadge = acc.sessionsCount > 0
                    ? `<span class="font-mono-code font-extrabold ${acc.avgScore >= 60 ? 'text-emerald-700' : 'text-[#B45309]'}">${acc.avgScore}/80</span><div class="text-[10px] text-[#6E655D]">Max: ${acc.maxScore} • ${acc.avgRt}s</div>`
                    : `<span class="text-[#6E655D]">Belum tes</span>`;

                return `
                    <tr class="hover:bg-[#FAF8F4]">
                        <td class="py-2.5 px-3">
                            <div class="font-heading font-bold text-[#1F1A17]">${escapeHtml(acc.username)}</div>
                            <div class="text-[10px] text-[#6E655D]">${escapeHtml(acc.region)} • ${escapeHtml(acc.target)}</div>
                        </td>
                        <td class="py-2.5 px-3 text-right font-mono-code font-bold text-[#0F766E]">
                            Rp ${Number(acc.balance || 0).toLocaleString('id-ID')}
                            <div class="text-[9.5px] text-[#6E655D]">Kuota: L1(${Number((acc.quotas && acc.quotas.easy) || 0)}) L2(${Number((acc.quotas && acc.quotas.hard) || 0)}) L3(${Number((acc.quotas && acc.quotas.geo3) || 0)})</div>
                        </td>
                        <td class="py-2.5 px-3 text-center font-mono-code font-bold text-[#1F1A17]">${acc.sessionsCount}×</td>
                        <td class="py-2.5 px-3 text-right">${avgBadge}</td>
                        <td class="py-2.5 px-3 text-right">
                            <div class="inline-flex items-center gap-1">
                                <button type="button" onclick="window.__pcatQuickTopup('${safeUserAttr}', 25000)" class="px-2 py-1 rounded-lg bg-[#FAF8F4] hover:bg-[#FEF3C7] border border-[#D6CCBE] font-mono-code text-[10px] font-bold text-[#1F1A17] cursor-pointer">+25rb</button>
                                <button type="button" onclick="window.__pcatQuickTopup('${safeUserAttr}', 77000)" class="px-2 py-1 rounded-lg bg-[#0F766E] hover:bg-[#115E59] font-mono-code text-[10px] font-bold text-white cursor-pointer">+77rb</button>
                                <button type="button" onclick="window.__pcatPickUserToGrant('${safeUserAttr}')" class="px-2 py-1 rounded-lg bg-[#1E1916] hover:bg-[#332B26] text-[#FDE68A] text-[10px] font-bold cursor-pointer">Custom</button>
                            </div>
                        </td>
                    </tr>
                `;
            }).join('');
        },

        exportCSV() {
            const rows = [
                ['Username', 'Wilayah', 'Target Instansi', 'Saldo (Rp)', 'Jumlah Sesi', 'Rata-Rata Skor (1-80)', 'Skor Tertinggi', 'Rata-Rata Respon (dtk)']
            ];
            (this.accountsCache || []).forEach(a => {
                rows.push([
                    `"${String(a.username).replace(/"/g, '""')}"`,
                    `"${String(a.region).replace(/"/g, '""')}"`,
                    `"${String(a.target).replace(/"/g, '""')}"`,
                    a.balance,
                    a.sessionsCount,
                    a.avgScore,
                    a.maxScore,
                    a.avgRt
                ]);
            });
            const csv = rows.map(r => r.join(',')).join('\n');
            const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `laporan-akun-precision-${new Date().toISOString().slice(0, 10)}.csv`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
            safeNotify('Laporan perkembangan & saldo seluruh akun berhasil diunduh (CSV).');
        }
    };

    window.__pcatQuickTopup = async function(username, amount) {
        if (typeof window.applyBalanceChangeToParticipant === 'function') {
            await window.applyBalanceChangeToParticipant(username, amount, 'add');
        }
        // Pastikan juga tersinkron ke /user_profiles Firebase untuk lintas device
        const prof = await CrossDeviceSync.fetchCloudProfileByUsername(username);
        if (prof) {
            await CrossDeviceSync.pushCloudProfile({
                name: prof.username,
                region: prof.region,
                target: prof.target,
                balance: Number(prof.balance || 0) + Number(amount),
                quotas: prof.quotas,
                isOwner: false
            });
        }
        await AdminAccountsManager.fetchAllAccountsReport();
    };

    window.__pcatPickUserToGrant = function(username) {
        const inp = document.getElementById('adm-grant-username');
        if (inp) {
            inp.value = username;
            inp.focus();
            if (typeof window.refreshAdminGrantBalancePreview === 'function') {
                window.refreshAdminGrantBalancePreview();
            }
            inp.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    };

    /* =========================================================================
       INTEGRASI HOOK (MONKEY-PATCH NON-DESTRUKTIF KE FUNGSI INDEX.HTML)
       ========================================================================= */
    function installUpgrades() {
        // 1. Hook buildPacketColumnSets -> Gunakan Engine Anti-Repeat >= 95% & Full Pool
        if (typeof window.buildPacketColumnSets === 'function') {
            window.buildPacketColumnSets = function(typeKey, packetId) {
                const isSamplePreview = Boolean(
                    document.getElementById('modal-sample-question') &&
                    !document.getElementById('modal-sample-question').classList.contains('hidden')
                );
                return QuestionEngine.generateVaried10Columns(typeKey, packetId, isSamplePreview);
            };
        }

        // 2. Hook startExamSession -> Tampilkan Tutorial 20 Detik sebelum mulai tes asli
        if (typeof window.startExamSession === 'function') {
            const origStartExamSession = window.startExamSession;
            window.startExamSession = function(typeKey, skipTutorial = false) {
                if (skipTutorial) {
                    return origStartExamSession(typeKey);
                }

                if (typeof userState === 'undefined' || !userState) return;
                if (typeof maintenanceConfig !== 'undefined' && maintenanceConfig.enabled && !window.adminUnlocked && !userState.isOwner) {
                    return origStartExamSession(typeKey);
                }

                // Validasi kuota lebih dulu sebelum masuk tutorial agar peserta tidak buang waktu jika kuota 0
                if (!userState.isOwner) {
                    if (typeKey === 'demo' && (userState.quotas.demo <= 0 || (typeof deviceLock !== 'undefined' && deviceLock.demoConsumed))) {
                        safeNotify('Kuota Demo 1× pada akun ini sudah terpakai. Silakan pilih paket latihan.');
                        return;
                    }
                    if ((userState.quotas[typeKey] || 0) <= 0) {
                        safeNotify('Kuota simulasi habis. Silakan Top-Up saldo dan beli paket latihan.');
                        if (typeof switchDashTab === 'function') switchDashTab('katalog');
                        return;
                    }
                }

                PreExamTutorial.open(typeKey, () => {
                    origStartExamSession(typeKey);
                });
            };
        }

        // 3. Hook handleLogin -> Dukung Login Lintas Device & Auto-Login
        if (typeof window.handleLogin === 'function') {
            const origHandleLogin = window.handleLogin;
            window.handleLogin = async function(e) {
                if (e && typeof e.preventDefault === 'function') e.preventDefault();

                const nameInput = document.getElementById('reg-fullname');
                const regionSelect = document.getElementById('reg-region');
                const targetSelect = document.getElementById('reg-target');
                const autoCheck = document.getElementById('pcat-autologin-check');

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
                        // Izinkan lintas device: perbarui deviceLock agar mengikuti akun cloud yang ditemukan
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
                    } else if (typeof deviceLock !== 'undefined' && deviceLock.boundUsername && deviceLock.boundUsername.toLowerCase() !== rawInputName.toLowerCase()) {
                        // User baru mengetik akun baru di perangkat ini setelah menekan "Ganti Akun"
                        deviceLock.boundUsername = null;
                        deviceLock.boundRegion = null;
                        deviceLock.boundTarget = null;
                        deviceLock.boundBalance = 0;
                        deviceLock.boundQuotas = { demo: 1, easy: 0, hard: 0, geo3: 0 };
                        deviceLock.demoConsumed = false;
                        deviceLock.testHistory = [];
                        localStorage.setItem(STORAGE_KEY_DEVICE, JSON.stringify(deviceLock));
                    }
                }

                // Jalankan alur login bawaan index.html
                origHandleLogin({ preventDefault: () => {} });

                // Simpan Auto-Login & dorong profil ke cloud
                if (typeof userState !== 'undefined' && userState) {
                    if (!autoCheck || autoCheck.checked) {
                        CrossDeviceSync.saveAutoLoginData({
                            username: userState.name,
                            region: userState.region,
                            target: userState.target,
                            isOwner: userState.isOwner
                        });
                    } else {
                        CrossDeviceSync.clearAutoLoginData();
                    }
                    CrossDeviceSync.pushCloudProfile(userState);
                }
            };
        }

        // 4. Hook saveUserState & logoutParticipant -> Sinkron otomatis ke cloud & bersihkan auto-login saat keluar
        if (typeof window.saveUserState === 'function') {
            const origSaveUserState = window.saveUserState;
            window.saveUserState = function() {
                origSaveUserState();
                if (typeof userState !== 'undefined' && userState && !userState.isOwner) {
                    CrossDeviceSync.pushCloudProfile(userState);
                }
            };
        }

        if (typeof window.logoutParticipant === 'function') {
            const origLogout = window.logoutParticipant;
            window.logoutParticipant = function() {
                CrossDeviceSync.clearAutoLoginData();
                origLogout();
                setTimeout(() => CrossDeviceSync.injectCrossDeviceControlsOnLanding(), 60);
            };
        }

        // 5. Hook renderAdminDashboard -> Tampilkan Direktori Semua Akun (Saldo & Rata-Rata)
        if (typeof window.renderAdminDashboard === 'function') {
            const origRenderAdmin = window.renderAdminDashboard;
            window.renderAdminDashboard = function() {
                origRenderAdmin();
                AdminAccountsManager.ensureAdminPanelDOM();
                AdminAccountsManager.fetchAllAccountsReport();
            };
        }

        // 6. Tambahkan tombol "Salin Link Auto-Login (Buka di Laptop/HP)" di Header Dashboard
        if (typeof window.updateDashboardUI === 'function') {
            const origUpdateDash = window.updateDashboardUI;
            window.updateDashboardUI = function() {
                origUpdateDash();
                const topupBtn = document.querySelector('#view-dashboard header button[onclick="openTopupModal()"]');
                if (topupBtn && !document.getElementById('btn-copy-autologin-link')) {
                    const btn = document.createElement('button');
                    btn.id = 'btn-copy-autologin-link';
                    btn.type = 'button';
                    btn.className = 'hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#FAF8F4] hover:bg-[#FEF3C7] border border-[#EAE4DA] text-[11px] font-heading font-bold text-[#1F1A17] transition cursor-pointer';
                    btn.title = 'Salin tautan untuk langsung masuk dengan akun & saldo yang sama di HP atau Laptop lain';
                    btn.textContent = 'Link Lintas Device';
                    btn.addEventListener('click', () => {
                        if (!window.userState) return;
                        const link = `${window.location.origin}${window.location.pathname}?auto_user=${encodeURIComponent(window.userState.name)}`;
                        const ta = document.createElement('textarea');
                        ta.value = link;
                        ta.style.position = 'fixed';
                        ta.style.opacity = '0';
                        document.body.appendChild(ta);
                        ta.select();
                        try {
                            document.execCommand('copy');
                            safeNotify('Link Auto-Login lintas device disalin! Buka link ini di Laptop/HP lain untuk langsung masuk.');
                        } catch (err) {
                            safeNotify('Gagal menyalin link otomatis.');
                        }
                        document.body.removeChild(ta);
                    });
                    topupBtn.parentNode.insertBefore(btn, topupBtn);
                }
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
