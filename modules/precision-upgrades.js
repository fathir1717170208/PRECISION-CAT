// ... existing code ...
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
// ... existing code ...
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

            // Event saat admin mengetik / memilih username di form tambah saldo
            grantInput.addEventListener('input', () => this.renderSelectedAccountCard());
            grantInput.addEventListener('change', () => this.renderSelectedAccountCard());

            // Setelah form submit tambah saldo, refresh data akun otomatis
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
// ... existing code ...
    window.__pcatPickUserToGrant = function(username) {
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
// ... existing code ...
        // 3. Hook handleLogin -> Dukung Login Lintas Device & Auto-Login (Otomatis Selalu Aktif)
        if (typeof window.handleLogin === 'function') {
            const origHandleLogin = window.handleLogin;
            window.handleLogin = async function(e) {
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
                    }
                }

                // Jalankan alur login bawaan index.html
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
// ... existing code ...
        // 5. Hook renderAdminDashboard -> Sisipkan Info Akun Ringkas di bagian Tambah Saldo
        if (typeof window.renderAdminDashboard === 'function') {
            const origRenderAdmin = window.renderAdminDashboard;
            window.renderAdminDashboard = function() {
                origRenderAdmin();
                AdminAccountsManager.ensureAdminPanelDOM();
                AdminAccountsManager.fetchAllAccountsReport();
            };
        }

        // Sinkronkan juga perubahan saldo saat Admin menekan "Set Saldo" atau "+ Tambah"
        if (typeof window.applyBalanceChangeToParticipant === 'function') {
            const origApplyBalance = window.applyBalanceChangeToParticipant;
            window.applyBalanceChangeToParticipant = async function(targetName, amountVal, mode) {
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
