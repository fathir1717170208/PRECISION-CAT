// =========================================================================
// FILE: media-apresiasi.js
// Modul Eksternal Pengelola Video Apresiasi Pasca-Tes — Precision CAT
// Fitur Self-Healing:
// 1. Otomatis mengganti tampilan tombol upload lama di index.html agar
//    semua peserta melihat tampilan seragam tanpa tombol unggah.
// 2. Membersihkan tag <source> lama & memuat video dari server Vercel/CDN.
// =========================================================================
(function registerPrecisionMediaModule() {
    const SUPABASE_TARUNA_VIDEO_URL = 'https://ydauobjtxtgalzbkhlbn.supabase.co/storage/v1/object/public/media/taruna-semangat.mp4.mp4';

    const MEDIA_CONFIG = {
        videoSources: [
            SUPABASE_TARUNA_VIDEO_URL,
            'taruna-semangat.mp4',
            '/taruna-semangat.mp4',
            './taruna-semangat.mp4',
            'https://cdn.jsdelivr.net/gh/fathir1717170208/PRECISION-CAT@main/taruna-semangat.mp4',
            'https://raw.githubusercontent.com/fathir1717170208/PRECISION-CAT/main/taruna-semangat.mp4',
            './media/taruna-semangat.mp4',
            './assets/taruna-semangat.mp4'
        ],
        externalVideoUrl: SUPABASE_TARUNA_VIDEO_URL,
        loop: false,
        defaultMutedFallback: true
    };

    /**
     * Memastikan overlay cadangan tidak pernah menampilkan tombol upload peserta,
     * bahkan jika index.html di server masih memakai markup versi lama.
     */
    function sanitizeFallbackMarkup(fallbackEl, diagnosticText) {
        if (!fallbackEl) return;
        const isOwnerOrAdmin = Boolean(
            (typeof adminUnlocked !== 'undefined' && adminUnlocked) ||
            (typeof userState !== 'undefined' && userState && userState.isOwner)
        );

        const ownerNoteHtml = (isOwnerOrAdmin && diagnosticText)
            ? `<div class="mt-2 px-3 py-1.5 rounded-lg bg-black/40 border border-amber-400/30 font-mono-code text-[10.5px] text-amber-200">${diagnosticText}</div>`
            : '';

        fallbackEl.innerHTML = `
            <div class="w-16 h-16 rounded-2xl bg-[#B45309]/30 border border-[#F59E0B]/55 text-[#FBBF24] flex items-center justify-center shadow-lg">
                <svg class="w-9 h-9" viewBox="0 0 24 24" fill="none">
                    <path d="M7 4h10v6a5 5 0 0 1-10 0V4Z" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="1.8"/>
                    <path d="M7 6H4.5a1.5 1.5 0 0 0-1.5 1.5v1A3.5 3.5 0 0 0 6.5 12H7M17 6h2.5A1.5 1.5 0 0 1 21 7.5v1a3.5 3.5 0 0 1-3.5 3.5H17" stroke="currentColor" stroke-width="1.8"/>
                    <path d="M12 15v4M8.5 19.5h7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
                </svg>
            </div>
            <div class="space-y-1 max-w-sm">
                <div class="font-heading font-extrabold text-base text-white">Apresiasi Taruna Precision</div>
                <p class="text-xs text-stone-300 leading-relaxed">
                    Tetap fokus dan konsisten di setiap kolom. Setiap sesi latihan membawa Anda lebih dekat ke target seleksi!
                </p>
                ${ownerNoteHtml}
            </div>
        `;
    }

    function buildResolvedCandidates(adminGlobalUrl) {
        const rawList = [];
        if (adminGlobalUrl && typeof adminGlobalUrl === 'string' && adminGlobalUrl.trim()) {
            rawList.push(adminGlobalUrl.trim());
        }
        if (SUPABASE_TARUNA_VIDEO_URL) {
            rawList.push(SUPABASE_TARUNA_VIDEO_URL);
        }
        if (MEDIA_CONFIG.externalVideoUrl && MEDIA_CONFIG.externalVideoUrl.trim()) {
            rawList.push(MEDIA_CONFIG.externalVideoUrl.trim());
        }

        // Bangun URL absolut berbasis domain aktif (Vercel / localhost)
        try {
            const resolvedPrimary = new URL('taruna-semangat.mp4', window.location.href).href;
            rawList.push(resolvedPrimary);
        } catch (e) {}

        MEDIA_CONFIG.videoSources.forEach(src => {
            if (src && typeof src === 'string') rawList.push(src);
        });

        // Hilangkan duplikat URL sambil menjaga urutan prioritas
        return Array.from(new Set(rawList));
    }

    function attachAndPlay(videoEl, fallbackEl, adminGlobalUrl, onMuteSync) {
        if (!videoEl) return;

        // Bersihkan tag <source> statis bawaan HTML lama agar tidak memicu error prematur
        try {
            const legacySources = videoEl.querySelectorAll('source');
            legacySources.forEach(s => s.remove());
        } catch (e) {}

        sanitizeFallbackMarkup(fallbackEl, '');
        if (fallbackEl) fallbackEl.classList.add('hidden');

        const candidates = buildResolvedCandidates(adminGlobalUrl);
        let attemptIndex = 0;
        let isResolved = false;

        videoEl.playsInline = true;
        videoEl.setAttribute('playsinline', '');
        videoEl.setAttribute('webkit-playsinline', '');
        videoEl.preload = 'auto';

        function tryNextSource() {
            if (isResolved) return;
            if (attemptIndex >= candidates.length) {
                console.warn('[Precision Media] Semua sumber video gagal dimuat:', candidates);
                sanitizeFallbackMarkup(
                    fallbackEl,
                    'Info Owner: File /taruna-semangat.mp4 belum merespon di server. Cek link langsung: ' + window.location.origin + '/taruna-semangat.mp4'
                );
                if (fallbackEl) fallbackEl.classList.remove('hidden');
                if (typeof onMuteSync === 'function') onMuteSync();
                return;
            }

            const currentSrc = candidates[attemptIndex++];

            const handleSuccess = () => {
                if (isResolved) return;
                isResolved = true;
                videoEl.onerror = null;
                if (fallbackEl) fallbackEl.classList.add('hidden');
                try {
                    if (videoEl.readyState >= 1) videoEl.currentTime = 0;
                } catch (e) {}
                tryPlayWithSoundFallback(videoEl, onMuteSync);
            };

            videoEl.onerror = () => {
                if (isResolved) return;
                console.warn('[Precision Media] Sumber tidak tersedia, mencoba cadangan:', currentSrc);
                tryNextSource();
            };

            videoEl.onloadeddata = handleSuccess;
            videoEl.oncanplay = handleSuccess;

            try {
                videoEl.loop = Boolean(MEDIA_CONFIG.loop);
                videoEl.muted = false;
                videoEl.src = currentSrc;
                videoEl.load();
            } catch (err) {
                tryNextSource();
            }
        }

        tryNextSource();
    }

    function tryPlayWithSoundFallback(videoEl, onMuteSync) {
        try {
            const playPromise = videoEl.play();
            if (playPromise && typeof playPromise.catch === 'function') {
                playPromise
                    .catch(() => {
                        if (MEDIA_CONFIG.defaultMutedFallback) {
                            videoEl.muted = true;
                            videoEl.play().catch(() => {});
                        }
                    })
                    .finally(() => {
                        if (typeof onMuteSync === 'function') onMuteSync();
                    });
            } else if (typeof onMuteSync === 'function') {
                onMuteSync();
            }
        } catch (e) {
            if (typeof onMuteSync === 'function') onMuteSync();
        }
    }

    /**
     * Pengawas otomatis: jika layar #view-celebration dibuka pada index.html versi lama,
     * langsung ambil alih pemutaran video dan hapus tombol unggah lokal.
     */
    function setupAutoStageObserver() {
        if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
        const celebView = document.getElementById('view-celebration');
        if (!celebView) return;

        const observer = new MutationObserver(() => {
            if (!celebView.classList.contains('hidden')) {
                const videoEl = document.getElementById('celebration-video');
                const fallbackEl = document.getElementById('celeb-video-fallback');
                const globalUrl = (typeof globalMediaConfig !== 'undefined' && globalMediaConfig && globalMediaConfig.videoUrl)
                    ? globalMediaConfig.videoUrl
                    : '';
                if (videoEl && (!videoEl.currentSrc || videoEl.error)) {
                    attachAndPlay(videoEl, fallbackEl, globalUrl, () => {
                        const lbl = document.getElementById('celeb-mute-label');
                        if (lbl && videoEl) lbl.textContent = videoEl.muted ? 'Nyalakan Suara' : 'Suara Aktif';
                    });
                } else if (fallbackEl) {
                    sanitizeFallbackMarkup(fallbackEl, '');
                }
            }
        });

        observer.observe(celebView, { attributes: true, attributeFilter: ['class'] });
    }

    if (typeof document !== 'undefined') {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', setupAutoStageObserver);
        } else {
            setupAutoStageObserver();
        }
    }

    if (typeof window !== 'undefined') {
        window.PRECISION_MEDIA_CONFIG = MEDIA_CONFIG;
        window.PrecisionMediaLoader = {
            attachAndPlay,
            sanitizeFallbackMarkup,
            version: '1.2.0'
        };
    }
})();
