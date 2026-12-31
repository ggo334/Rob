# Atribusi Aset (Wajib Dibaca)

Game **ROB · Realm of Blocks** memakai tekstur dan efek suara dari game open-source
**Minetest Game (kini: Luanti Game)** — <https://github.com/luanti-org/minetest_game>.

## Lisensi

- **Media (tekstur .png & suara .ogg):** CC BY-SA 3.0 Unported
  (<http://creativecommons.org/licenses/by-sa/3.0/>)
- **Kode game asal:** LGPL 2.1
- Copyright media: (C) 2010–2012 celeron55, Perttu Ahola `<celeron55@gmail.com>`,
  serta penulis lain di setiap mod (lihat `README.txt` di folder mod masing-masing).

## Jumlah aset yang dipakai

- Tekstur: **447 file** (`assets/tex/`)
- Suara: **108 file** (`assets/sfx/`)

| Mod | Tekstur | Suara |
|---|---|---|
| `beds` | 15 | 0 |
| `binoculars` | 1 | 0 |
| `boats` | 2 | 0 |
| `bones` | 5 | 0 |
| `bucket` | 4 | 0 |
| `butterflies` | 6 | 0 |
| `carts` | 16 | 3 |
| `creative` | 5 | 0 |
| `default` | 241 | 77 |
| `doors` | 13 | 8 |
| `dye` | 15 | 0 |
| `env_sounds` | 0 | 6 |
| `farming` | 37 | 0 |
| `fire` | 3 | 9 |
| `fireflies` | 5 | 0 |
| `flowers` | 12 | 0 |
| `keys` | 2 | 0 |
| `map` | 1 | 0 |
| `mtg_craftguide` | 6 | 0 |
| `player_api` | 2 | 0 |
| `screwdriver` | 1 | 0 |
| `sfinv` | 1 | 0 |
| `stairs` | 6 | 0 |
| `tnt` | 18 | 3 |
| `vessels` | 7 | 0 |
| `wool` | 15 | 0 |
| `xpanes` | 8 | 2 |

## Konsekuensi CC BY-SA 3.0

Karena media berlisensi CC BY-SA 3.0:

1. **Nama pencipta harus dicantumkan** (sudah dilakukan di file ini dan di layar kredit dalam game).
2. **Berbagi serupa (ShareAlike):** bila kamu mendistribusikan versi modifikasi dari
   tekstur/suara tersebut, karya turunan itu wajib memakai lisensi yang sama (CC BY-SA 3.0).
3. **Tidak ada tambahan pembatasan** (DRM/lisensi tertutup) khusus pada file media tersebut.

Kode game (JavaScript di `src/`) adalah karya baru dan tidak wajib CC BY-SA;
hanya file media di `assets/tex` dan `assets/sfx` yang mengikuti aturan di atas.

## Bila ingin menghapus aset

Hapus folder `assets/tex` dan `assets/sfx`, lalu ganti pemetaan nama tekstur di
`src/blocks.js` (konstanta `DEF`) dengan asetmu sendiri.
