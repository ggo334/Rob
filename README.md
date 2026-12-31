# ROB · Realm of Blocks (3D first-person + APK Android)

Game 3D blok first-person (Three.js, dibungkus WebView menjadi APK Android).
Fitur yang diperbaiki/dijalankan di versi ini:

- **Gerak maju jalan** — `W` / dorong joystick ke atas menggerakkan pemain
  searah hadap kamera; vektor kecepatan dihitung ulang setiap frame, jadi
  karakter terus melangkah selama tombol ditahan (tidak berhenti di satu langkah).
- **Kamera first-person** — kamera ada di kepala pemain; drag sisi kanan layar
  (atau gerak mouse) memutar yaw/pitch, sehingga pandangan selalu mengikuti arah hadap.
- **Dunia balok** — terrain voxel prosedural (rumput, tanah, batu, pohon),
  gravitasi + lompat, klik kiri menambang blok, klik kanan menaruh blok.
- **Facecam berfungsi** — overlay kamera depan bulat: tombol 📷 atau `G`,
  bisa digeser, tombol ⇄ mirror, dobel-klik ubah ukuran; tombol ⏺ / `M`
  merekam `.webm` (di APK otomatis tersimpan ke `Movies/ROB`).
- Mob berkeliaran & mengejar, barang bisa diambil, misi kumpul 10 barang,
  HP/cooldown skill (Q dash-lompat, R pulih, V gelombang), simpan `localStorage`.

> Catatan: desain besar voxel 3D (three.js, 9 biome, combat penuh) dari
> draf sebelumnya tidak ikut sumbernya di sesi ini, jadi versi ini adalah
> game 2D mandiri yang langsung bisa di-build jadi APK.

## Struktur

```
Rob/
├─ app/
│  ├─ build.gradle
│  └─ src/main/
│     ├─ AndroidManifest.xml        # izin CAMERA, hardware accel
│     ├─ java/com/ggo334/rob/MainActivity.java   # WebView + izin kamera + simpan webm
│     ├─ assets/web/
│     │  ├─ index.html              # HUD + layar menu/jeda/mati/rekam
│     │  ├─ style.css / game.css
│     │  ├─ lib/three.min.js        # Three.js r160 bundle lokal (offline)
│     │  ├─ game.js                 # scene 3D, fisika, kamera, facecam, tas/barang
│     │  └─ textures/*.jpg          # 20 tekstur piksel
│     └─ res/                       # tema, ikon, string
├─ textures/                        # salinan mentah aset tekstur
├─ .github/workflows/android-apk.yml # build APK otomatis di GitHub Actions
└─ gradlew / gradle/wrapper/
```

## Kontrol

| Aksi | Desktop | Android |
|---|---|---|
| Maju / gerak | `W A S D` / panah | joystick kiri (dorong atas = maju) |
| Lihat sekitar | drag mouse / klik-seret | drag area kanan layar |
| Tambang blok | klik kiri | tombol 🔫 |
| Taruh blok | klik kanan | tombol ＋ |
| Tanam benih (bunga/pohon) | pilih benih di tas, klik kanan | pilih benih, tekan ＋ di tanah |
| Lompat | `Space` | tombol ▲ Lompat |
| Dash cepat | `Q` | tap ikon Q |
| Tas / ganti item | `I` | tombol 🎒 |
| Pulih HP | `R` | tap ikon R |
| Gelombang | `V` | tap ikon V |
| Lari (desktop) | tahan `Shift` | — |
| Facecam | `G` | tombol 📷 |
| Rekam webm | `M` | tombol ⏺ |
| Menu jeda | `Esc` | tombol ☰ |

## Build APK lokal

Butuh JDK 11+ dan Android SDK platform 33 / build-tools 33.0.2.

```bash
export JAVA_HOME=/path/to/jdk-11
export ANDROID_HOME=/path/to/Android/Sdk
./gradlew assembleDebug
# hasil: app/build/outputs/apk/debug/app-debug.apk
```

## Build lewat GitHub Actions

Push ke branch `main` (atau jalankan workflow **Build Android APK** manual
dari tab Actions), lalu unduh artifact `rob-realm-of-blocks-debug-apk`.

## Aset

Tekstur piksel bergaya minetest_game (Luanti). Lihat `ATTRIBUTION.md`.
