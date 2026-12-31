# Atribusi Aset (Wajib Dibaca)

Game **ROB · Realm of Blocks** memakai media (tekstur & suara) dari game open-source
**Minetest Game (kini: Luanti Game)** — <https://github.com/luanti-org/minetest_game>
(branch `master`, mod `default`).

## Lisensi media (tekstur .png & suara .ogg)

- **Lisensi:** Creative Commons Attribution-ShareAlike 3.0 Unported (CC BY-SA 3.0)
  <http://creativecommons.org/licenses/by-sa/3.0/>
- **Hak cipta media:** (C) 2010–2012 celeron55, Perttu Ahola `<celeron55@gmail.com>`,
  serta kontributor lain (lihat `README.txt` di tiap mod pada repositori sumber).
- **Kode sumber game asal:** LGPL 2.1 — tidak ada kode Lua/C++ yang disalin;
  yang dipakai hanya file media `.png` dan `.ogg`.

## Daftar file Luanti yang dipakai

### Tekstur blok (`app/src/main/assets/web/textures/lu_*.png`)

| File ROB | Sumber (`mods/default/textures/`) |
|---|---|
| lu_grass_side.png | default_grass_side.png |
| lu_dirt.png | default_dirt.png |
| lu_stone.png | default_stone.png |
| lu_cobble.png | default_cobble.png |
| lu_sand.png | default_desert_sand.png |
| lu_sandstone.png | default_sandstone_block.png |
| lu_planks.png | default_wood.png |
| lu_trunk.png | default_tree.png |
| lu_leaves.png | default_leaves.png |
| lu_brick.png | default_brick.png |
| lu_mese.png | default_mese_block.png |
| lu_coalblock.png | default_coal_block.png |
| lu_steelblock.png | default_steel_block.png |
| lu_obsidian.png | default_obsidian.png |
| lu_snow.png | default_snow.png |
| lu_desertstone.png | default_desert_stone.png |

### Tekstur barang (`lu_*.png`)

| File ROB | Sumber |
|---|---|
| lu_pick_steel.png | default_tool_steelpick.png |
| lu_sword_stone.png | default_tool_stonesword.png |
| lu_apple.png | default_apple.png |
| lu_coal.png | default_coal_lump.png |
| lu_iron.png | default_iron_lump.png |
| lu_diamond.png | default_diamond.png |
| lu_mese_crystal.png | default_mese_crystal_fragment.png |
| lu_stick.png | default_stick.png |
| lu_clay.png | default_clay_lump.png |
| lu_bronze.png | default_bronze_ingot.png |

### Senjata & alat (`lu_sword_*.png`, `lu_pick_*.png`)

| File ROB | Sumber |
|---|---|
| lu_sword_wood.png | default_tool_woodsword.png |
| lu_sword_stone.png | default_tool_stonesword.png |
| lu_sword_bronze.png | default_tool_bronzesword.png |
| lu_sword_steel.png | default_tool_steelsword.png |
| lu_sword_mese.png | default_tool_mesesword.png |
| lu_sword_diamond.png | default_tool_diamondsword.png |
| lu_pick_wood.png | default_tool_woodpick.png |
| lu_pick_stone.png | default_tool_stonepick.png |
| lu_pick_bronze.png | default_tool_bronzepick.png |
| lu_pick_steel.png | default_tool_steelpick.png |
| lu_pick_mese.png | default_tool_mesepick.png |
| lu_pick_diamond.png | default_tool_diamondpick.png |

### Tanaman: bunga & bibit pohon (`mods/flowers/textures/`, `mods/default/textures/`)

| File ROB | Sumber |
|---|---|
| lu_flower_rose.png | flowers_rose.png |
| lu_flower_tulip.png | flowers_tulip.png |
| lu_flower_tulip_black.png | flowers_tulip_black.png |
| lu_flower_dandelion_yellow.png | flowers_dandelion_yellow.png |
| lu_flower_dandelion_white.png | flowers_dandelion_white.png |
| lu_flower_viola.png | flowers_viola.png |
| lu_flower_geranium.png | flowers_geranium.png |
| lu_sapling.png | default_sapling.png |

### Alat tambahan: kapak & sekop (`mods/default/textures/`)

| File ROB | Pola sumber |
|---|---|
| lu_axe_wood.png … lu_axe_diamond.png | default_tool_woodaxe.png, stoneaxe, bronzeaxe, steelaxe, meseaxe, diamondaxe |
| lu_shovel_wood.png … lu_shovel_diamond.png | default_tool_woodshovel.png, stoneshovel, bronzeshovel, steelshovel, meseshovel, diamondshovel |

### Bahan, bijih, ingot, barang kecil (`mods/default/textures/`)

| File ROB | Pola sumber |
|---|---|
| lu_copper_lump.png / lu_copper_ingot.png | default_copper_lump.png / default_copper_ingot.png |
| lu_tin_lump.png / lu_tin_ingot.png | default_tin_lump.png / default_tin_ingot.png |
| lu_gold_lump.png / lu_gold_ingot.png | default_gold_lump.png / default_gold_ingot.png |
| lu_steel_ingot.png | default_steel_ingot.png |
| lu_obsidian_shard.png | default_obsidian_shard.png |
| lu_paper.png / lu_book.png / lu_book_written.png | default_paper.png / default_book.png / default_book_written.png |
| lu_snowball.png / lu_papyrus.png | default_snowball.png / default_papyrus.png |
| lu_cactus_seedling.png / lu_mese_crystal_full.png | tekstur tunas kaktus dan kristal mese default |

### Blok koleksi dekoratif (`mods/default/textures/`)

| File ROB | Pola sumber |
|---|---|
| lu_bronze_block.png, lu_copper_block.png, lu_gold_block.png, lu_tin_block.png | default_*_block.png |
| lu_meselamp.png, lu_bookshelf.png, lu_obsidian_glass.png | default_meselamp.png / default_bookshelf.png / default_obsidian_glass.png |
| lu_desert_cobble.png, lu_desert_stone_brick.png, lu_desert_sandstone_brick.png, lu_sandstone_brick.png | tekstur batu gurun dan bata pasir default |

### Efek suara (`app/src/main/assets/web/sounds/`)

| File ROB | Sumber (`mods/default/sounds/`) | Pemakaian |
|---|---|---|
| s_grass.ogg | default_dig_crumbly.ogg | menambang rumput/tanah |
| s_stone.ogg | default_dig_cracky.1.ogg | menambang batu |
| s_wood.ogg | default_dig_choppy.1.ogg | menambang kayu |
| s_leaves.ogg | default_dig_snappy.ogg | menambang daun |
| s_place.ogg | default_place_node.1.ogg | memasang balok |
| s_pickup.ogg | default_dug_node.1.ogg | mengambil barang |
| s_hurt.ogg | player_damage.ogg | pemain terluka |

## Aset lain

- 20 file `.jpg` piksel kiriman pengguna (`textures/00_*` … `19_*`) dipakai pada
  sprite mob dan beberapa ikon cadangan; tidak ada lisensi eksplisit yang menyertai
  unggahan. Ganti dengan aset berlisensi bebas jika aplikasi didistribusikan ulang.
- Kode game (JavaScript `game.js`, Java `MainActivity.java`, Gradle) adalah karya
  baru; tidak terikat CC BY-SA.
- Sprite hewan (babi, ayam, sapi, domba) digambar prosedural dengan kanvas piksel
  di `game.js` (`animalCanvas`); bukan media pihak ketiga.

## Kewajiban ShareAlike (CC BY-SA 3.0)

1. Atribusi tetap dicantumkan (file ini dan layar kredit dalam game).
2. Modifikasi ulang atas media Luanti wajib dirilis dengan lisensi yang sama (CC BY-SA 3.0).
3. Jangan menambahkan DRM atau batasan lisensi tertutup pada file media tersebut.
