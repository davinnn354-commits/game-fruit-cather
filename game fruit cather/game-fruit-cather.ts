// --- 1. DEFINISI TIPE DATA TYPESCRIPT (Type Safety) ---
type ItemKind = 'fruit' | 'heart' | 'bomb'; // Membatasi jenis item hanya 3 macam ini
type ThemeMode = 'siang' | 'sore' | 'malam'; // Membatasi pilihan preset tema

// Struktur data untuk setiap objek yang jatuh dari atas
interface FallingItem {
    x: number;      // Posisi horizontal
    y: number;      // Posisi vertikal
    vy: number;     // Kecepatan jatuh ke bawah
    emoji: string;  // Gambar ikon buah/bom/hati
    kind: ItemKind; // Kategori item
}

// Struktur data untuk teks melayang (+10, -1 ❤️, dll.)
interface PopupText {
    x: number;
    y: number;
    text: string;
    color: string;
    life: number;   // Tingkat transparansi (1 = jelas, 0 = menghilang)
}

// Struktur data posisi dan ukuran keranjang pemain
interface Basket {
    x: number;
    y: number;
    w: number;
    h: number;
}

// --- 2. MENGAMBIL ELEMEN HTML (DOM) ---
const root = document.documentElement;
const themeToggleBtn = document.getElementById('theme-toggle-btn') as HTMLButtonElement;
const themePanel = document.getElementById('theme-panel') as HTMLDivElement;

const canvas = document.getElementById('gameCanvas') as HTMLCanvasElement;
const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
const wrapper = document.getElementById('game-wrapper') as HTMLDivElement;

const hud = document.getElementById('hud') as HTMLDivElement;
const startScreen = document.getElementById('start-screen') as HTMLDivElement;
const gameoverScreen = document.getElementById('gameover-screen') as HTMLDivElement;
const scoreEl = document.getElementById('score') as HTMLSpanElement;
const bestEl = document.getElementById('best') as HTMLSpanElement;
const livesEl = document.getElementById('lives') as HTMLDivElement;

let basketColor: string = '#a1662f'; // Warna default badan keranjang

// --- 3. LOGIKA PENGUBAH TEMA CSS ---
themeToggleBtn.addEventListener('click', () => {
    themePanel.classList.toggle('hidden'); // Buka/tutup panel tema
});

// Mengubah variabel CSS secara real-time saat color picker digeser
(document.getElementById('pick-sky') as HTMLInputElement).addEventListener('input', (e: Event) => {
    root.style.setProperty('--langit-atas', (e.target as HTMLInputElement).value);
});
(document.getElementById('pick-grass') as HTMLInputElement).addEventListener('input', (e: Event) => {
    root.style.setProperty('--rumput-atas', (e.target as HTMLInputElement).value);
});
(document.getElementById('pick-btn') as HTMLInputElement).addEventListener('input', (e: Event) => {
    root.style.setProperty('--warna-tombol', (e.target as HTMLInputElement).value);
});
(document.getElementById('pick-basket') as HTMLInputElement).addEventListener('input', (e: Event) => {
    basketColor = (e.target as HTMLInputElement).value;
});

// Menerapkan paket kombinasi warna (Siang, Sore, atau Malam)
function setPreset(mode: ThemeMode): void {
    const presets: Record<ThemeMode, Record<string, string>> = {
        siang: {
            '--bg-luar': '#1b3320',
            '--langit-atas': '#64b5f6',
            '--langit-bawah': '#e3f2fd',
            '--rumput-atas': '#66bb6a',
            '--rumput-bawah': '#388e3c',
            '--warna-tombol': '#ff9800',
            '--bayangan-tombol': '#e65100'
        },
        sore: {
            '--bg-luar': '#3e1f14',
            '--langit-atas': '#ff7043',
            '--langit-bawah': '#ffe082',
            '--rumput-atas': '#8d6e63',
            '--rumput-bawah': '#4e342e',
            '--warna-tombol': '#e64a19',
            '--bayangan-tombol': '#bf360c'
        },
        malam: {
            '--bg-luar': '#090d16',
            '--langit-atas': '#0f172a',
            '--langit-bawah': '#1e293b',
            '--rumput-atas': '#14532d',
            '--rumput-bawah': '#052e16',
            '--warna-tombol': '#0284c7',
            '--bayangan-tombol': '#0369a1'
        }
    };

    const selected = presets[mode];
    Object.keys(selected).forEach(key => {
        root.style.setProperty(key, selected[key]);
    });
}

// Menghubungkan tombol preset di HTML dengan fungsi setPreset
document.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach(btn => {
    btn.addEventListener('click', () => {
        const mode = btn.dataset.preset as ThemeMode;
        if (mode) setPreset(mode);
    });
});

// --- 4. VARIABEL STATUS PERMAINAN ---
let width: number = 400;
let height: number = 700;
let running: boolean = false;
let score: number = 0;
// Mengambil rekor tertinggi yang tersimpan di browser (localStorage)
let best: number = parseInt(localStorage.getItem('penjagaBuahBest') || '0', 10);
let lives: number = 3;
const MAX_LIVES: number = 5;
let shakeTimer: number = 0; // Durasi efek layar bergetar saat nyawa berkurang

const basket: Basket = { x: 200, y: 620, w: 96, h: 46 };
let items: FallingItem[] = [];
let popups: PopupText[] = [];

// Menyesuaikan ukuran kanvas mengikuti ukuran layar perangkat
function resize(): void {
    width = wrapper.clientWidth;
    height = wrapper.clientHeight;
    canvas.width = width;
    canvas.height = height;
    basket.y = height - 70;
    if (basket.x > width - basket.w / 2) basket.x = width / 2;
}
window.addEventListener('resize', resize);
resize();

// --- 5. KONTROL PEMAIN (Keyboard, Mouse, & Layar Sentuh) ---
const keys = { left: false, right: false };
window.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = true;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = true;
});
window.addEventListener('keyup', (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
});

function moveBasket(clientX: number): void {
    if (!running) return;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    // Membatasi gerakan keranjang agar tidak keluar batas kiri/kanan layar
    basket.x = Math.max(basket.w / 2 + 6, Math.min(width - basket.w / 2 - 6, x));
}

canvas.addEventListener('mousemove', (e: MouseEvent) => moveBasket(e.clientX));
canvas.addEventListener('touchstart', (e: TouchEvent) => {
    if (e.touches.length > 0) moveBasket(e.touches[0].clientX);
}, { passive: true });
canvas.addEventListener('touchmove', (e: TouchEvent) => {
    if (e.touches.length > 0) moveBasket(e.touches[0].clientX);
}, { passive: true });

// --- 6. EFEK SUARA SINTETIS (Web Audio API) ---
const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
const audioCtx: AudioContext = new AudioContextClass();

function playSound(freq: number, type: OscillatorType = 'sine', dur: number = 0.14): void {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + dur);
}

// --- 7. LOGIKA KEMUNCULAN ITEM & NYAWA ---
const FRUITS: string[] = ['🍎', '🍊', '🍌', '🍇', '🍓', '🍉', '🍑'];

function spawnItem(): void {
    const r = Math.random();
    const x = 32 + Math.random() * (width - 64);
    // Kecepatan jatuh meningkat bertahap seiring bertambahnya skor
    const speed = 2.6 + Math.min(score / 350, 3.5) + Math.random() * 1.1;

    if (r < 0.06 && lives < MAX_LIVES) {
        items.push({ x, y: -25, vy: speed, emoji: '💖', kind: 'heart' }); // 6% peluang hati
    } else if (r < 0.22) {
        items.push({ x, y: -25, vy: speed * 1.05, emoji: '💣', kind: 'bomb' }); // 16% peluang bom
    } else {
        const emoji = FRUITS[Math.floor(Math.random() * FRUITS.length)];
        items.push({ x, y: -25, vy: speed, emoji, kind: 'fruit' }); // 78% peluang buah segar
    }
}

function addPopup(x: number, y: number, text: string, color: string): void {
    popups.push({ x, y, text, color, life: 1 });
}

// Dipanggil ketika buah jatuh ke tanah atau pemain menangkap bom
function loseLife(x: number, y: number, reason: string): void {
    lives--;
    shakeTimer = 12; // Picu getaran layar
    playSound(150, 'sawtooth', 0.28);
    addPopup(x, y, reason, '#d50000');
    updateHUD();
    if (lives <= 0) endGame(); // Akhiri permainan jika nyawa habis
}

function updateHUD(): void {
    scoreEl.textContent = score.toString();
    if (score > best) {
        best = score;
        localStorage.setItem('penjagaBuahBest', best.toString());
    }
    bestEl.textContent = best.toString();
    livesEl.textContent = lives > 0 ? '❤️'.repeat(lives) : '💔';
}

// --- 8. MULAI & AKHIRI PERMAINAN ---
function startGame(): void {
    score = 0;
    lives = 3;
    items = [];
    popups = [];
    shakeTimer = 0;
    basket.x = width / 2;
    themePanel.classList.add('hidden');
    updateHUD();

    startScreen.classList.add('hidden');
    gameoverScreen.classList.add('hidden');
    hud.classList.remove('hidden');

    running = true;
    lastTime = performance.now();
    spawnTimer = 0;
    requestAnimationFrame(loop);
}

function endGame(): void {
    running = false;
    (document.getElementById('final-score') as HTMLElement).textContent = score.toString();
    (document.getElementById('final-best') as HTMLElement).textContent = best.toString();
    hud.classList.add('hidden');
    gameoverScreen.classList.remove('hidden');
}

(document.getElementById('start-btn') as HTMLButtonElement).addEventListener('click', startGame);
(document.getElementById('restart-btn') as HTMLButtonElement).addEventListener('click', startGame);

// --- 9. MENGGAMBAR KERANJANG & LOOP UTAMA GAME ---
function drawBasket(): void {
    const { x, y, w, h } = basket;

    // Bagian dalam keranjang (gelap)
    ctx.fillStyle = '#3e2723';
    ctx.beginPath();
    ctx.ellipse(x, y - h / 2, w / 2, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Badan keranjang (mengikuti warna pilihan user)
    ctx.fillStyle = basketColor;
    ctx.strokeStyle = '#3e2723';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y - h / 2);
    ctx.lineTo(x + w / 2, y - h / 2);
    ctx.lineTo(x + w * 0.36, y + h / 2);
    ctx.lineTo(x - w * 0.36, y + h / 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Bibir atas keranjang
    ctx.fillStyle = '#d79e63';
    ctx.fillRect(x - w / 2 - 4, y - h / 2 - 5, w + 8, 9);
    ctx.strokeRect(x - w / 2 - 4, y - h / 2 - 5, w + 8, 9);
}

let lastTime: number = 0;
let spawnTimer: number = 0;

// Mesin utama permainan yang berjalan ~60 FPS
function loop(now: number): void {
    if (!running) return;
    const dt = Math.min(now - lastTime, 50);
    lastTime = now;

    // Gerakkan keranjang jika tombol panah keyboard ditekan
    if (keys.left) basket.x -= 8.5;
    if (keys.right) basket.x += 8.5;
    basket.x = Math.max(basket.w / 2 + 6, Math.min(width - basket.w / 2 - 6, basket.x));

    // Atur jeda kemunculan buah baru (makin tinggi skor, makin cepat muncul)
    const spawnInterval = Math.max(550, 1050 - score * 0.3);
    spawnTimer += dt;
    if (spawnTimer >= spawnInterval) {
        spawnItem();
        spawnTimer = 0;
    }

    ctx.save();
    // Efek layar bergetar saat kehilangan nyawa
    if (shakeTimer > 0) {
        shakeTimer--;
        ctx.translate((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10);
    }

    ctx.clearRect(-20, -20, width + 40, height + 40);

    // Gambar garis tanah di bagian paling bawah
    const groundY = height - 22;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
    ctx.fillRect(0, groundY, width, 22);

    ctx.font = '34px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Perbarui posisi & cek tabrakan setiap item
    for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        it.y += it.vy;
        ctx.fillText(it.emoji, it.x, it.y);

        // Cek apakah posisi item berada di dalam area mulut keranjang
        const inX = Math.abs(it.x - basket.x) < basket.w / 2 + 6;
        const inY = it.y >= basket.y - basket.h / 2 - 6 && it.y <= basket.y + 14;

        if (inX && inY) {
            if (it.kind === 'fruit') {
                score += 10;
                playSound(540, 'sine', 0.12);
                addPopup(it.x, basket.y - 28, '+10', '#1b5e20');
                updateHUD();
            } else if (it.kind === 'heart') {
                if (lives < MAX_LIVES) lives++;
                playSound(780, 'triangle', 0.2);
                addPopup(it.x, basket.y - 30, '+1 ❤️', '#e91e63');
                updateHUD();
            } else if (it.kind === 'bomb') {
                items.splice(i, 1);
                loseLife(it.x, basket.y - 28, '💣 -1 ❤️');
                if (!running) { ctx.restore(); return; }
                continue;
            }
            items.splice(i, 1);
            continue;
        }

        // Cek apakah item jatuh melewati keranjang dan menyentuh tanah
        if (it.y >= groundY - 8) {
            items.splice(i, 1);
            if (it.kind === 'fruit') {
                loseLife(it.x, groundY - 24, 'Jatuh! -1 ❤️');
                if (!running) { ctx.restore(); return; }
            }
        }
    }

    drawBasket();

    // Gambar dan gerakkan teks notifikasi poin ke atas
    ctx.font = 'bold 17px Segoe UI';
    for (let i = popups.length - 1; i >= 0; i--) {
        const p = popups[i];
        p.y -= 1.3;
        p.life -= 0.028;
        if (p.life <= 0) {
            popups.splice(i, 1);
            continue;
        }
        ctx.globalAlpha = p.life;
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, p.x, p.y);
        ctx.globalAlpha = 1;
    }

    ctx.restore();
    requestAnimationFrame(loop); // Ulangi frame berikutnya
}

export {}; // Mencegah bentrok variabel global dengan game.js di editor