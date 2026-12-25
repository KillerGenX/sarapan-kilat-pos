# Roadmap Pengembangan — Sarapan Kilat POS

Dokumen ini merangkum fondasi yang sudah disiapkan di **v1** serta rencana modul **v2 / v3** yang siap ditambahkan tanpa membongkar arsitektur inti.

## v1 — Production Core (Selesai)
- 2 Role (`Owner` & `Penjaga Cabang`) dengan isolasi cabang & penyembunyian margin dari layar penjaga.
- Mobile-first POS: Buka Shift, Input Titipan (`Masuk`/`Sisa` + `Bayar Tunai`), `Kas Keluar`, Tutup Shift & Audit `Selisih Kas` + Kunci Shift.
- Upload foto bukti opsional (`proof-photos` bucket di Supabase Storage).
- Owner BI Dashboard (Recharts), Monitor Shift & Unlock/Koreksi, Rekap & Slip Penitip (**1-Klik WA `wa.me`** + **Export Excel**), Pengeluaran Lain (Owner), dan Master Data full CRUD.

## v2 — Komunikasi, Promo & Portal Penitip
1. **Pengumuman & Blast WA Member**
   - *Hook siap pakai:* tabel `announcements` + kolom `consignors.phone` & `consignors.broadcast_opt_in`.
   - Rencana: panel kirim pengumuman libur cabang / info stok / himbauan kemasan, serta integrasi WA Gateway (Fonnte / Wablas / Meta Cloud API).
2. **Promo & Happy Hour Clearance (10.30–11.30)**
   - *Hook siap pakai:* kolom `consignment_entries.discount_amount`.
   - Rencana: aturan bundling otomatis menjelang tutup lapak untuk menekan angka retur/sisa.
3. **Portal Cek Mandiri Penitip**
   - Rencana: tautan ringan per penitip (berbasis token / nomor WA) agar 120+ penitip dapat memantau box laku & hak bayar secara mandiri tanpa chat manual setiap hari.

## v3 — Loyalitas Pelanggan, PO & Keamanan Lanjutan
1. **Fitur Pelanggan & Stamp Digital**
   - Tabel `customers` + `loyalty_stamps` (beli 10x gratis 1 box 5K).
2. **Pre-Order (PO) Pesanan Besar / Kantor**
   - Modul pemesanan H-1 lengkap dengan DP/Transfer dan notifikasi kuota produksi ke penitip.
3. **Pindah Stok Antar Cabang & Notifikasi Alert Owner**
   - Transfer stok antar tenda tanpa memicu selisih kas palsu, plus alert otomatis jika cabang belum buka shift atau selisih kas melebihi ambang batas.
4. **Upgrade Autentikasi ke Supabase Auth + Strict RLS**
   - Migrasi dari `app_users.pin_code` ke Supabase Auth (JWT + bcrypt/argon2) dan pengetatan policy RLS berbasis `branch_id` / role claim.
