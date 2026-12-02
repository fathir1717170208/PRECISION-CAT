// =========================================================================
// FILE: media-apresiasi.js
// Modul Eksternal Pengelola Video Apresiasi Pasca-Tes — Precision CAT
// Dilengkapi jalur absolut Vercel, jalur relatif, dan cadangan GitHub Raw.
// =========================================================================
(function registerPrecisionMediaModule() {
    const MEDIA_CONFIG = {
        videoSources: [
            '/taruna-semangat.mp4',
            './taruna-semangat.mp4',
            'https://cdn.jsdelivr.net/gh/fathir1717170208/PRECISION-CAT@main/taruna-semangat.mp4',
            'https://raw.githubusercontent.com/fathir1717170208/PRECISION-CAT/main/taruna-semangat.mp4',
            './media/taruna-semangat.mp4',
            './assets/taruna-semangat.mp4'
        ],
        externalVideoUrl: '',
        loop: false,
        defaultMutedFallback: true
    };

    function attachAndPlay(videoEl, fallbackEl, adminGlobalUrl, onMuteSync) {
        if (!videoEl) return;

        const candidates = [];
        if (adminGlobalUrl && typeof adminGlobalUrl === 'string' && adminGlobalUrl.trim()) {
            candidates.push(adminGlobalUrl.trim());
        }
        if (MEDIA_CONFIG.externalVideoUrl && MEDIA_CONFIG.externalVideoUrl.trim()) {
            candidates.push(MEDIA_CONFIG.externalVideoUrl.trim());
        }
        MEDIA_CONFIG.videoSources.forEach(src => {
            if (src && typeof src === 'string') candidates.push(src);
        });

        let attemptIndex = 0;

        videoEl.playsInline = true;
        videoEl.setAttribute('playsinline', '');
        videoEl.setAttribute('webkit-playsinline', '');

        function tryNextSource() {
            if (attemptIndex >= candidates.length) {
                console.warn('[Precision Media] Semua sumber video gagal dimuat:', candidates);
                if (fallbackEl) fallbackEl.classList.remove('hidden');
                if (typeof onMuteSync === 'function') onMuteSync();
                return;
            }

            const currentSrc = candidates[attemptIndex++];
            videoEl.onerror = () => {
                console.warn('[Precision Media] Gagal memuat sumber:', currentSrc);
                tryNextSource();
            };

            videoEl.onloadeddata = () => {
                if (fallbackEl) fallbackEl.classList.add('hidden');
                try {
                    if (videoEl.readyState >= 1) videoEl.currentTime = 0;
                } catch (e) {}
                tryPlayWithSoundFallback(videoEl, onMuteSync);
            };

            videoEl.loop = Boolean(MEDIA_CONFIG.loop);
            videoEl.muted = false;
            videoEl.src = currentSrc;
            videoEl.load();
        }

        if (fallbackEl) fallbackEl.classList.add('hidden');
        tryNextSource();
    }

    function tryPlayWithSoundFallback(videoEl, onMuteSync) {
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
    }

    if (typeof window !== 'undefined') {
        window.PRECISION_MEDIA_CONFIG = MEDIA_CONFIG;
        window.PrecisionMediaLoader = {
            attachAndPlay,
            version: '1.1.0'
        };
    }
})();
