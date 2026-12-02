// =========================================================================
// FILE: bank-soal-level1-2.js
// Bank Soal Terpisah & Terstruktur — Precision CAT (Level 1 & Level 2)
// - Level 1 (Rp 77.000 / 8x Tes): +15 Set Karakter & Alfanumerik Kembar
// - Level 2 (Rp 140.000 / 13x Tes): +15 Set Simbol Sulit, Operator & Glif
// Terdaftar otomatis ke BANK_SOAL_KECERMATAN.mudah & .sulit pada index.html
// dengan proteksi try/catch dan filter anti-duplikat.
// =========================================================================
(function registerLevel1And2Banks() {
    const TAMBAHAN_LEVEL_1_KEMBAR = [
        ['I', 'l', '1', '|', 'i'],
        ['O', '0', 'Q', 'D', 'G'],
        ['S', '5', '8', 'B', '$'],
        ['Z', '2', '7', 'T', 'I'],
        ['m', 'n', 'h', 'u', 'r'],
        ['p', 'q', 'b', 'd', '9'],
        ['v', 'w', 'y', 'x', 'k'],
        ['C', 'G', 'O', 'Q', 'U'],
        ['E', 'F', 'P', 'R', 'B'],
        ['H', 'N', 'M', 'W', 'K'],
        ['A', 'V', 'Y', 'X', 'K'],
        ['6', '9', 'b', 'g', 'q'],
        ['3', '8', 'B', 'S', '5'],
        ['J', 'L', 'I', 'T', '1'],
        ['c', 'e', 'o', 'a', 'd']
    ];

    const TAMBAHAN_LEVEL_2_GLIF = [
        ['∑', '∏', '∫', '∮', '∂'],
        ['∀', '∃', '∄', '∈', '∉'],
        ['⊂', '⊃', '⊆', '⊇', '⊄'],
        ['∧', '∨', '¬', '⊻', '⊼'],
        ['⊢', '⊣', '⊤', '⊥', '⊨'],
        ['◁', '▷', '△', '▽', '◇'],
        ['◐', '◑', '◒', '◓', '◔'],
        ['◰', '◱', '◲', '◳', '◫'],
        ['⊞', '⊟', '⊠', '⊡', '▣'],
        ['↺', '↻', '⟲', '⟳', '⇄'],
        ['⇒', '⇐', '⇔', '⇑', '⇓'],
        ['★', '☆', '✦', '✧', '✩'],
        ['⊕', '⊖', '⊗', '⊘', '⊙'],
        ['⌘', '⌗', '⌭', '⌬', '⌮'],
        ['ξ', 'ζ', 'η', 'μ', 'ν']
    ];

    /**
     * Menambahkan array set 5 simbol ke target array tanpa duplikasi isi.
     */
    function appendUniqueSets(targetArr, newSets) {
        const existingKeys = new Set(targetArr.map(row => Array.isArray(row) ? row.join('|') : ''));
        let added = 0;

        newSets.forEach(row => {
            if (Array.isArray(row) && row.length === 5) {
                const sig = row.join('|');
                if (!existingKeys.has(sig)) {
                    targetArr.push(row);
                    existingKeys.add(sig);
                    added++;
                }
            }
        });
        return added;
    }

    try {
        if (typeof BANK_SOAL_KECERMATAN !== 'undefined') {
            let addedL1 = 0;
            let addedL2 = 0;

            if (Array.isArray(BANK_SOAL_KECERMATAN.mudah)) {
                addedL1 = appendUniqueSets(BANK_SOAL_KECERMATAN.mudah, TAMBAHAN_LEVEL_1_KEMBAR);
            }
            if (Array.isArray(BANK_SOAL_KECERMATAN.sulit)) {
                addedL2 = appendUniqueSets(BANK_SOAL_KECERMATAN.sulit, TAMBAHAN_LEVEL_2_GLIF);
            }

            if (typeof window !== 'undefined') {
                window.PRECISION_BANK_L12_STATUS = {
                    addedLevel1Sets: addedL1,
                    totalLevel1Sets: BANK_SOAL_KECERMATAN.mudah.length,
                    addedLevel2Sets: addedL2,
                    totalLevel2Sets: BANK_SOAL_KECERMATAN.sulit.length
                };
            }
        }
    } catch (err) {
        console.warn('[Precision Bank Level 1 & 2] Gagal mendaftarkan set tambahan:', err);
    }
})();
