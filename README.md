# ROB · Realm of Blocks (demo 2D + APK Android)

Game kecil 2D kanvas yang dibungkus WebView menjadi APK Android.
Fitur yang diperbaiki/dijalankan di versi ini:

- **Gerak maju jalan** — `W` / tombol atas joystick (dan `A S D` + stik kiri)
  menggerakkan karakter setiap frame; karakter terus melangkah selama tombol ditahan.
- **Kamera mengikuti pemain** — kamera smooth mengikuti posisi karakter dan
  di-clamp ke batas dunia.
- **Facecam berfungsi** — overlay kamera depan bulat: tombol 📷 atau `G`,
  bisa digeser, tombol ⇄ untuk mirror, dobel-klik untuk ubah ukuran;
  tombol ⏺ atau `M` merekam gameplay menjadi file `.webm` (di APK otomatis
  disimpan ke `Movies/ROB`).
- **Kontrol sentuh** — joystick kiri + tombol serang / dash / lari.
- Mob berkeliaran & mengejar, barang bisa diambil, misi kumpul 10 barang,
  HP/cooldown skill (Q dash, R pulih, V gelombang), minimap, simpan otomatis
  ke `localStorage`.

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
│     │  ├─ game.js                 # loop, fisika, kamera, facecam, mob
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
| Serang | klik kiri | tombol 🔫 |
| Dash | `Q` / `Space` | tombol ⤒ |
| Pulih HP | `R` | tap ikon R |
| Gelombang | `V` | tap ikon V |
| Lari | `Shift` | tombol » |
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
