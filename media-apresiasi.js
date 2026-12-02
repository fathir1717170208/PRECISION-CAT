
// =========================================================================
// FILE: media-apresiasi.js
// Modul Eksternal Pengelola Video Apresiasi Pasca-Tes — Precision CAT
// Skema terpisah seperti bank-soal.js agar index.html tetap bersih & ringan.
//
// CARA PAKAI DI GITHUB:
// 1. Upload file video Anda ke repositori GitHub (misal di folder utama atau
//    folder "media/") dengan nama: taruna-semangat.mp4
// 2. Pastikan file media-apresiasi.js ini berada di folder yang sama dengan
//    index.html.
// 3. Jika ingin mengganti nama file atau memakai link URL (Supabase Storage /
//    CDN / GitHub Raw), cukup ubah daftar "videoSources" di bawah ini.
// =========================================================================
(function registerPrecisionMediaModule() {
    const MEDIA_CONFIG = {
        // Daftar jalur video di repositori GitHub/Vercel yang dicoba otomatis:
        videoSources: [
            './taruna-semangat.mp4',
            './media/taruna-semangat.mp4',
            './assets/taruna-semangat.mp4',
            './video/taruna-semangat.mp4'
        ],
        // Opsional: isi URL langsung jika video di-host di Supabase Storage / CDN
        externalVideoUrl: '',
        // Pengaturan pemutaran bawaan
        loop: false,
        defaultMutedFallback: true
    };

    /**
     * Mencoba memuat video global untuk semua peserta secara berurutan:
     * 1. URL Video Global dari Admin Panel (tersinkronisasi Firebase)
     * 2. externalVideoUrl di file media-apresiasi.js ini
     * 3. File taruna-semangat.mp4 di repositori GitHub/Vercel
     */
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

        function tryNextSource() {
            if (attemptIndex >= candidates.length) {
                if (fallbackEl) fallbackEl.classList.remove('hidden');
                if (typeof onMuteSync === 'function') onMuteSync();
                return;
            }

            const currentSrc = candidates[attemptIndex++];
            videoEl.onerror = () => {
                tryNextSource();
            };
            videoEl.onloadeddata = () => {
                if (fallbackEl) fallbackEl.classList.add('hidden');
                if (typeof onMuteSync === 'function') onMuteSync();
            };

            videoEl.loop = Boolean(MEDIA_CONFIG.loop);
            videoEl.src = currentSrc;
            videoEl.load();
            videoEl.currentTime = 0;
            videoEl.muted = false;
            tryPlayWithSoundFallback(videoEl, onMuteSync);
        }

        if (fallbackEl) fallbackEl.classList.add('hidden');
        tryNextSource();
    }

    /**
     * Browser modern kadang memblokir autoplay bersuara; otomatis jatuh ke muted
     * agar video tetap langsung bergerak mulus.
     */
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
            version: '1.0.0'
        };
    }
})();
