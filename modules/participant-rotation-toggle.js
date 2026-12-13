/**
 * Precision CAT — Fitur Kontrol Rotasi Mandiri untuk Peserta (1 File Plug & Play)
 * ===============================================================================
 * Cara Pasang:
 * 1. Simpan file ini di folder proyek (misal: modules/participant-rotation-toggle.js).
 * 2. Sisipkan 1 baris berikut sebelum tag </body> di index.html:
 *    <script src="modules/participant-rotation-toggle.js"></script>
 */
(function () {
    'use strict';

    const STORAGE_KEY = 'pcat_participant_rotation_enabled_v1';
    const DEFAULT_ROTATION_ENABLED = false; // Default OFF (posisi normal) agar ramah pemula

    function getRotationEnabled() {
        try {
            const saved = localStorage.getItem(STORAGE_KEY);
            if (saved === 'true') return true;
            if (saved === 'false') return false;
        } catch (e) {}
        return DEFAULT_ROTATION_ENABLED;
    }

    function setRotationEnabled(enabled, silent) {
        const isEnabled = Boolean(enabled);
        try {
            localStorage.setItem(STORAGE_KEY, isEnabled ? 'true' : 'false');
        } catch (e) {}

        applyRotationToDOM(isEnabled);
        syncAllControlsUI(isEnabled);

        if (!silent && typeof window.showToast === 'function') {
            window.showToast(
                isEnabled
                    ? 'Rotasi soal 90° / 180° / 270° DIAKTIFKAN (Mode Standar CAT).'
                    : 'Rotasi soal DIMATIKAN — gambar tampil normal (Mode Mudah).'
            );
        }
    }

    function applyRotationToDOM(isEnabled) {
        document.body.classList.toggle('pcat-user-no-rotation', !isEnabled);
    }

    function injectStyles() {
        if (document.getElementById('pcat-participant-rot-style')) return;
        const style = document.createElement('style');
        style.id = 'pcat-participant-rot-style';
        style.textContent = `
            body.pcat-user-no-rotation #exam-stimulus-grid > div > div,
            body.pcat-user-no-rotation #sample-modal-stim-grid > div > div {
                transform: none !important;
            }

            .pcat-pr-toggle-track {
                position: relative;
                display: inline-flex;
                align-items: center;
                width: 44px;
                height: 24px;
                border-radius: 9999px;
                background-color: #D6CCBE;
                transition: background-color 0.2s ease;
                flex-shrink: 0;
            }

            .pcat-pr-toggle-track::after {
                content: '';
                position: absolute;
                left: 3px;
                width: 18px;
                height: 18px;
                border-radius: 9999px;
                background-color: #FFFFFF;
                box-shadow: 0 1px 3px rgba(0, 0, 0, 0.24);
                transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1);
            }

            .pcat-pr-toggle-track[data-on="true"] {
                background-color: #B45309;
            }

            .pcat-pr-toggle-track[data-on="true"]::after {
                transform: translateX(20px);
            }
        `;
        document.head.appendChild(style);
    }

    function buildToggleButton(id) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.id = id;
        btn.className =
            'pcat-pr-btn inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl border border-[#D6CCBE] bg-white hover:bg-[#FEF3C7]/60 text-xs font-heading font-bold text-[#1F1A17] transition cursor-pointer shadow-xs';
        btn.innerHTML = `
            <span class="pcat-pr-badge px-2 py-0.5 rounded-md text-[10px] font-mono-code font-bold bg-emerald-100 text-emerald-800">NORMAL</span>
            <span class="pcat-pr-label">Rotasi 90°–270°</span>
            <span class="pcat-pr-toggle-track" data-on="false"></span>
        `;
        btn.addEventListener('click', function () {
            setRotationEnabled(!getRotationEnabled(), false);
        });
        return btn;
    }

    function injectControls() {
        // 1. Banner Pengaturan Cepat di Dashboard
        const dashBody = document.getElementById('dashboard-dynamic-body');
        if (dashBody && !document.getElementById('pcat-pr-dash-banner')) {
            const banner = document.createElement('div');
            banner.id = 'pcat-pr-dash-banner';
            banner.className =
                'pro-card-static p-3.5 sm:px-5 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-[#FAF8F4] to-white border border-[#EAE4DA]';
            banner.innerHTML = `
                <div class="flex items-center gap-3 min-w-0">
                    <div class="w-9 h-9 rounded-xl bg-[#FEF3C7] text-[#B45309] flex items-center justify-center shrink-0">
                        <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/>
                        </svg>
                    </div>
                    <div class="min-w-0">
                        <div class="font-heading font-bold text-xs sm:text-sm text-[#1F1A17]">
                            Pengaturan Rotasi Gambar Soal (90° / 180° / 270°)
                        </div>
                        <div class="pcat-pr-desc text-[11px] sm:text-xs text-[#6E655D]">
                            Saat ini posisi gambar normal (tanpa putaran). Aktifkan rotasi jika ingin tantangan standar CAT.
                        </div>
                    </div>
                </div>
            `;
            banner.appendChild(buildToggleButton('pcat-pr-dash-btn'));
            dashBody.parentNode.insertBefore(banner, dashBody);
        }

        // 2. Bar Kontrol di Layar Ujian CAT
        const examDots = document.getElementById('exam-col-dots');
        if (examDots && !document.getElementById('pcat-pr-exam-bar')) {
            const bar = document.createElement('div');
            bar.id = 'pcat-pr-exam-bar';
            bar.className =
                'mt-2.5 pt-2.5 border-t border-[#EAE4DA] flex flex-wrap items-center justify-between gap-2';
            bar.innerHTML = `
                <div class="text-[11px] text-[#6E655D]">
                    <strong class="text-[#1F1A17]">Tampilan Soal:</strong>
                    <span class="pcat-pr-desc">Posisi normal (tanpa rotasi). Anda dapat mengubahnya kapan saja.</span>
                </div>
            `;
            bar.appendChild(buildToggleButton('pcat-pr-exam-btn'));
            examDots.insertAdjacentElement('afterend', bar);
        }

        // 3. Saklar di Modal Contoh Soal / Tutorial
        const sampleBar = document.getElementById('sample-modal-answer-bar');
        if (sampleBar && !document.getElementById('pcat-pr-sample-wrap')) {
            const wrap = document.createElement('div');
            wrap.id = 'pcat-pr-sample-wrap';
            wrap.className =
                'pt-2.5 mt-1 border-t border-dashed border-[#EAE4DA] flex flex-col items-center gap-1.5';
            wrap.appendChild(buildToggleButton('pcat-pr-sample-btn'));
            sampleBar.insertAdjacentElement('afterend', wrap);
        }
    }

    function syncAllControlsUI(isEnabled) {
        document.querySelectorAll('.pcat-pr-btn').forEach(function (btn) {
            const track = btn.querySelector('.pcat-pr-toggle-track');
            const badge = btn.querySelector('.pcat-pr-badge');
            const label = btn.querySelector('.pcat-pr-label');

            if (track) track.setAttribute('data-on', isEnabled ? 'true' : 'false');
            if (label) label.textContent = isEnabled ? 'Rotasi 90°–270°: ON' : 'Rotasi 90°–270°: OFF';

            if (badge) {
                if (isEnabled) {
                    badge.textContent = 'ROTASI';
                    badge.className =
                        'pcat-pr-badge px-2 py-0.5 rounded-md text-[10px] font-mono-code font-bold bg-[#FEF3C7] text-[#92400E]';
                } else {
                    badge.textContent = 'NORMAL';
                    badge.className =
                        'pcat-pr-badge px-2 py-0.5 rounded-md text-[10px] font-mono-code font-bold bg-emerald-100 text-emerald-800';
                }
            }
        });

        document.querySelectorAll('.pcat-pr-desc').forEach(function (el) {
            el.textContent = isEnabled
                ? 'Rotasi 90°/180°/270° & cermin aktif (Mode Standar CAT). Klik saklar untuk kembali ke posisi normal.'
                : 'Gambar tampil normal tanpa rotasi (Mode Mudah). Klik saklar jika ingin mengaktifkan rotasi 90°–270°.';
        });
    }

    function init() {
        injectStyles();
        injectControls();
        const initial = getRotationEnabled();
        applyRotationToDOM(initial);
        syncAllControlsUI(initial);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    window.ParticipantRotationToggle = {
        isEnabled: getRotationEnabled,
        setEnabled: function (val) { setRotationEnabled(val, false); }
    };
})();
