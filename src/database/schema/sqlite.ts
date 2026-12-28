/*
──────────────────────────────────────────────────────────────
                           POSTdinus
        Simple & Efficient Point of Sale (PoS) System

            Author      : Tdinus.com
            Copyright   : (C) 2026 Tdinus.com
            License     : AplikasiKasir License

    Permission is granted to modify and distribute this
    software, but the author's name must not be removed
                     or altered.
──────────────────────────────────────────────────────────────
*/

import { sqliteTable, text, integer, real, index } from "drizzle-orm/sqlite-core";

export const roles = sqliteTable("roles", {
    id:
        integer("id")
        .primaryKey(),
    name:
        text("name")
        .unique()
        .notNull(),
    permission_level:
        integer("permission_level")
        .notNull(),
    created_ms:
        integer("created_ms")
        .notNull(),
    modified_ms:
        integer("modified_ms")
        .notNull(),
});

export const users = sqliteTable("users", {
    id:
        integer("id")
        .primaryKey(),
    username:
        text("username")
        .unique()
        .notNull(),
    full_name:
        text("full_name")
        .notNull(),
    password_hash:
        text("password_hash")
        .notNull(),
    profile_img:
        text("profile_img"),
    role_id:
        integer("role_id")
        .notNull()
        .references(() => roles.id, {
            onDelete: "cascade",
            onUpdate: "cascade"
        }),
    created_ms:
        integer("created_ms")
        .notNull(),
    modified_ms:
        integer("modified_ms")
        .notNull(),
});

export const kategori_barang = sqliteTable("kategori_barang", {
    id:
        integer("id")
        .primaryKey(),
    nama_kategori:
        text("nama_kategori")
        .unique()
        .notNull(),
    parent_id:
        integer("parent_id"),
    kode_divisi:
        text("kode_divisi"),
    created_ms:
        integer("created_ms")
        .notNull(),
    modified_ms:
        integer("modified_ms")
        .notNull(),
});

export const barang = sqliteTable("barang", {
    id:
        integer("id")
        .primaryKey(),
    nama_barang:
        text("nama_barang")
        .notNull(),
    stok_barang:
        real("stok_barang")
        .notNull(),
    kategori_barang_id:
        integer("kategori_barang_id")
        .notNull()
        .references(() => kategori_barang.id, {
            onDelete: "cascade",
            onUpdate: "cascade"
        }),
    harga_modal:
        integer("harga_modal")
        .notNull(),
    harga_jual:
        integer("harga_jual")
        .notNull(),
    barcode_barang:
        text("barcode_barang")
        .unique(),
    satuan:
        text("satuan")
        .notNull()
        .default("pcs"),
    is_timbangan:
        integer("is_timbangan")
        .notNull()
        .default(0),
    stok_minimum:
        real("stok_minimum")
        .notNull()
        .default(5),
    expired_date:
        text("expired_date"),
    harga_grosir_json:
        text("harga_grosir_json"),
    berat:
        real("berat")
        .notNull()
        .default(0),
    barang_jasa:
        integer("barang_jasa")
        .notNull()
        .default(0),
    diskon:
        real("diskon")
        .notNull()
        .default(0),
    type_diskon:
        integer("type_diskon")
        .notNull()
        .default(0),
    jenis_harga:
        text("jenis_harga")
        .notNull()
        .default("default"),
    letak_rak:
        text("letak_rak"),
    keterangan:
        text("keterangan"),
    tampil_di_toko:
        integer("tampil_di_toko")
        .notNull()
        .default(0),
    external_id:
        text("external_id"),
    created_ms:
        integer("created_ms")
        .notNull(),
    modified_ms:
        integer("modified_ms")
        .notNull(),
});

export const barang_masuk = sqliteTable("barang_masuk", {
    id:
        integer("id")
        .primaryKey(),
    barang_id:
        integer("barang_id")
        .notNull()
        .references(() => barang.id, {
            onDelete: "cascade",
            onUpdate: "cascade"
        }),
    deskripsi:
        text("deskripsi")
        .notNull(),
    jumlah_barang:
        real("jumlah_barang")
        .notNull(),
    supplier_id:
        integer("supplier_id"),
    no_faktur:
        text("no_faktur"),
    metode_bayar:
        text("metode_bayar")
        .notNull()
        .default("tunai"),
    jatuh_tempo:
        text("jatuh_tempo"),
    total_biaya:
        integer("total_biaya")
        .notNull()
        .default(0),
    satuan_masuk:
        text("satuan_masuk")
        .notNull()
        .default("pcs"),
    konversi_qty:
        real("konversi_qty")
        .notNull()
        .default(1),
    tanggal_key:
        integer("tanggal_key")
        .notNull(),
    created_ms:
        integer("created_ms")
        .notNull(),
    modified_ms:
        integer("modified_ms")
        .notNull(),
});

export const penjualan = sqliteTable("penjualan", {
    id:
        integer("id")
        .primaryKey(),
    kasir_id:
        integer("kasir_id")
        .notNull()
        .default(1)
        .references(() => users.id, {
            onDelete: "restrict",
            onUpdate: "cascade"
        }),
    no_struk:
        text("no_struk")
        .notNull(),
    total_barang:
        real("total_barang")
        .notNull(),
    total_harga_modal:
        integer("total_harga_modal")
        .notNull(),
    total_harga_jual:
        integer("total_harga_jual")
        .notNull(),
    diskon_total:
        integer("diskon_total")
        .notNull()
        .default(0),
    payment_method:
        text("payment_method")
        .notNull()
        .default("cash"),
    payment_details:
        text("payment_details"),
    shift_id:
        integer("shift_id"),
    cetak_nota:
        integer("cetak_nota")
        .notNull()
        .default(1),
    member_id:
        integer("member_id"),
    poin_earned:
        integer("poin_earned")
        .notNull()
        .default(0),
    poin_redeemed:
        integer("poin_redeemed")
        .notNull()
        .default(0),
    poin_discount:
        integer("poin_discount")
        .notNull()
        .default(0),
    tanggal_key:
        integer("tanggal_key")
        .notNull(),
    created_ms:
        integer("created_ms")
        .notNull(),
    modified_ms:
        integer("modified_ms")
        .notNull(),
});

export const penjualan_item = sqliteTable("penjualan_item", {
    id:
        integer("id")
        .primaryKey(),
    penjualan_id:
        integer("penjualan_id")
        .notNull()
        .references(() => penjualan.id, {
            onDelete: "cascade",
            onUpdate: "cascade"
        }),
    barang_id:
        integer("barang_id")
        .notNull(),
    nama_barang:
        text("nama_barang")
        .notNull(),
    jumlah:
        real("jumlah")
        .notNull(),
    satuan:
        text("satuan")
        .notNull()
        .default("pcs"),
    diskon_item:
        integer("diskon_item")
        .notNull()
        .default(0),
    harga_modal:
        integer("harga_modal")
        .notNull(),
    total_harga_modal:
        integer("total_harga_modal")
        .notNull(),
    harga_jual:
        integer("harga_jual")
        .notNull(),
    total_harga_jual:
        integer("total_harga_jual")
        .notNull(),
    tanggal_key:
        integer("tanggal_key")
        .notNull(),
    created_ms:
        integer("created_ms")
        .notNull(),
    modified_ms:
        integer("modified_ms")
        .notNull(),
});

export const pembukuan = sqliteTable("pembukuan", {
    id:
        integer("id")
        .primaryKey(),
    tipe:
        integer("tipe")
        .notNull(),
    deskripsi:
        text("deskripsi"),
    jumlah_uang:
        integer("jumlah_uang")
        .notNull(),
    referensi_id:
        integer("referensi_id"),
    tanggal_key:
        integer("tanggal_key")
        .notNull(),
    created_ms:
        integer("created_ms")
        .notNull(),
    modified_ms:
        integer("modified_ms")
        .notNull(),
});

export const retur_barang = sqliteTable("retur_barang", {
    id:
        integer("id")
        .primaryKey(),
    tanggal_key:
        integer("tanggal_key")
        .notNull(),
    barang_id:
        integer("barang_id")
        .notNull()
        .references(() => barang.id, {
            onDelete: "cascade",
            onUpdate: "cascade"
        }),
    deskripsi:
        text("deskripsi"),
    jumlah_barang:
        integer("jumlah_barang")
        .notNull(),
    created_ms:
        integer("created_ms")
        .notNull(),
    modified_ms:
        integer("modified_ms")
        .notNull(),
});

export const settings = sqliteTable("settings", {
    id:
        integer("id")
        .primaryKey(),
    section:
        text("section")
        .notNull(),
    key:
        text("key")
        .notNull(),
    value:
        text("value"),
    type:
        text("type")
        .notNull(),
    qris_enabled:
        integer("qris_enabled", { mode: "boolean" })
        .default(false),
    qris_payload:
        text("qris_payload"),
    qris_merchant_name:
        text("qris_merchant_name"),
    qris_mode:
        text("qris_mode")
        .default("dynamic"),
    created_ms:
        integer("created_ms"),
    modified_ms:
        integer("modified_ms"),
});

export const user_sessions = sqliteTable("user_sessions", {
    id:
        integer("id")
        .primaryKey(),
    user_id:
        integer("user_id")
        .notNull()
        .references(() => users.id, {
            onDelete: "cascade",
            onUpdate: "cascade",
        }),
    role_id:
        integer("role_id")
        .notNull()
        .references(() => roles.id, {
            onDelete: "cascade",
            onUpdate: "cascade"
        }),
    token:
        text("token")
        .notNull()
        .unique(),
    is_active:
        integer("is_active")
        .notNull()
        .default(0),
    created_ms:
        integer("created_ms")
        .notNull(),
    expired_ms:
        integer("expired_ms")
        .notNull(),
}, (table) => [
    index("user_sessions_user_id_idx").on(table.user_id),
]);

export const kasir_shifts = sqliteTable("kasir_shifts", {
    id: integer("id").primaryKey(),
    user_id: integer("user_id").notNull(),
    username: text("username").notNull(),
    full_name: text("full_name").notNull(),
    modal_awal: integer("modal_awal").notNull().default(0),
    total_penjualan_sistem: integer("total_penjualan_sistem").notNull().default(0),
    total_tunai_sistem: integer("total_tunai_sistem").notNull().default(0),
    total_qris_sistem: integer("total_qris_sistem").notNull().default(0),
    total_kartu_sistem: integer("total_kartu_sistem").notNull().default(0),
    uang_fisik_akhir: integer("uang_fisik_akhir"),
    selisih: integer("selisih"),
    catatan: text("catatan"),
    status: text("status").notNull().default("open"),
    opened_ms: integer("opened_ms").notNull(),
    closed_ms: integer("closed_ms"),
});

export const pending_transaksi = sqliteTable("pending_transaksi", {
    id: integer("id").primaryKey(),
    kasir_id: integer("kasir_id").notNull(),
    nama_antrean: text("nama_antrean").notNull(),
    catatan: text("catatan"),
    items_json: text("items_json").notNull(),
    total_amount: integer("total_amount").notNull().default(0),
    created_ms: integer("created_ms").notNull(),
});

export const audit_hapus_kasir = sqliteTable("audit_hapus_kasir", {
    id: integer("id").primaryKey(),
    kasir_id: integer("kasir_id").notNull(),
    kasir_nama: text("kasir_nama").notNull(),
    tipe_aksi: text("tipe_aksi").notNull(),
    barang_id: integer("barang_id"),
    nama_barang: text("nama_barang").notNull(),
    qty: real("qty").notNull(),
    harga: integer("harga").notNull(),
    total_nilai: integer("total_nilai").notNull(),
    alasan: text("alasan"),
    supervisor_pin_used: integer("supervisor_pin_used").notNull().default(0),
    tanggal_key: integer("tanggal_key").notNull(),
    created_ms: integer("created_ms").notNull(),
});

export const promos = sqliteTable("promos", {
    id: integer("id").primaryKey(),
    nama_promo: text("nama_promo").notNull(),
    tipe: text("tipe").notNull(),
    barang_id: integer("barang_id"),
    kategori_id: integer("kategori_id"),
    min_qty: real("min_qty").notNull().default(1),
    nilai_diskon: integer("nilai_diskon").notNull().default(0),
    bonus_barang_id: integer("bonus_barang_id"),
    bonus_qty: real("bonus_qty").notNull().default(0),
    harga_bundling: integer("harga_bundling"),
    start_date: text("start_date").notNull(),
    end_date: text("end_date").notNull(),
    is_active: integer("is_active").notNull().default(1),
    created_ms: integer("created_ms").notNull(),
    modified_ms: integer("modified_ms").notNull(),
});

export const barang_satuan = sqliteTable("barang_satuan", {
    id: integer("id").primaryKey(),
    barang_id: integer("barang_id").notNull(),
    nama_satuan: text("nama_satuan").notNull(),
    konversi: real("konversi").notNull().default(1),
    barcode: text("barcode"),
    harga_jual: integer("harga_jual").notNull().default(0),
    created_ms: integer("created_ms").notNull(),
    modified_ms: integer("modified_ms").notNull(),
});

export const suppliers = sqliteTable("suppliers", {
    id: integer("id").primaryKey(),
    nama_perusahaan: text("nama_perusahaan").notNull(),
    nama_sales: text("nama_sales"),
    no_hp: text("no_hp"),
    alamat: text("alamat"),
    kode_divisi: text("kode_divisi"),
    termin_tempo_hari: integer("termin_tempo_hari").notNull().default(30),
    created_ms: integer("created_ms").notNull(),
    modified_ms: integer("modified_ms").notNull(),
});

export const hutang_supplier = sqliteTable("hutang_supplier", {
    id: integer("id").primaryKey(),
    supplier_id: integer("supplier_id").notNull(),
    barang_masuk_id: integer("barang_masuk_id"),
    no_faktur: text("no_faktur").notNull(),
    total_hutang: integer("total_hutang").notNull().default(0),
    sudah_dibayar: integer("sudah_dibayar").notNull().default(0),
    sisa_hutang: integer("sisa_hutang").notNull().default(0),
    tanggal_faktur: text("tanggal_faktur").notNull(),
    jatuh_tempo: text("jatuh_tempo").notNull(),
    status: text("status").notNull().default("belum_lunas"),
    catatan: text("catatan"),
    created_ms: integer("created_ms").notNull(),
    modified_ms: integer("modified_ms").notNull(),
});

export const hutang_pembayaran = sqliteTable("hutang_pembayaran", {
    id: integer("id").primaryKey(),
    hutang_id: integer("hutang_id").notNull(),
    jumlah_bayar: integer("jumlah_bayar").notNull(),
    metode_bayar: text("metode_bayar").notNull().default("cash"),
    catatan: text("catatan"),
    tanggal_bayar: text("tanggal_bayar").notNull(),
    created_ms: integer("created_ms").notNull(),
});

export const stock_opname_sessions = sqliteTable("stock_opname_sessions", {
    id: integer("id").primaryKey(),
    kode_so: text("kode_so").notNull(),
    cakupan: text("cakupan").notNull().default("semua"),
    filter_value: text("filter_value"),
    status: text("status").notNull().default("draft"),
    total_selisih_qty: real("total_selisih_qty").notNull().default(0),
    total_selisih_hpp: integer("total_selisih_hpp").notNull().default(0),
    catatan: text("catatan"),
    user_id: integer("user_id").notNull(),
    created_ms: integer("created_ms").notNull(),
    finalized_ms: integer("finalized_ms"),
});

export const stock_opname_items = sqliteTable("stock_opname_items", {
    id: integer("id").primaryKey(),
    session_id: integer("session_id").notNull(),
    barang_id: integer("barang_id").notNull(),
    nama_barang: text("nama_barang").notNull(),
    satuan: text("satuan").notNull().default("pcs"),
    stok_sistem: real("stok_sistem").notNull().default(0),
    stok_fisik: real("stok_fisik").notNull().default(0),
    selisih_qty: real("selisih_qty").notNull().default(0),
    harga_modal: integer("harga_modal").notNull().default(0),
    selisih_hpp: integer("selisih_hpp").notNull().default(0),
});

export const stock_adjustments = sqliteTable("stock_adjustments", {
    id: integer("id").primaryKey(),
    barang_id: integer("barang_id").notNull(),
    nama_barang: text("nama_barang").notNull(),
    qty: real("qty").notNull(),
    satuan: text("satuan").notNull().default("pcs"),
    alasan: text("alasan").notNull(),
    catatan: text("catatan"),
    kerugian_hpp: integer("kerugian_hpp").notNull().default(0),
    user_id: integer("user_id").notNull(),
    tanggal_key: integer("tanggal_key").notNull(),
    created_ms: integer("created_ms").notNull(),
});

export const members = sqliteTable("members", {
    id: integer("id").primaryKey(),
    kode_member: text("kode_member").notNull().unique(),
    nama: text("nama").notNull(),
    no_hp: text("no_hp"),
    alamat: text("alamat"),
    tanggal_lahir: text("tanggal_lahir"),
    catatan: text("catatan"),
    level: text("level").notNull().default("Reguler"),
    status: text("status").notNull().default("aktif"),
    poin: integer("poin").notNull().default(0),
    total_belanja: integer("total_belanja").notNull().default(0),
    diskon_persen: real("diskon_persen").notNull().default(0),
    created_ms: integer("created_ms").notNull(),
    modified_ms: integer("modified_ms").notNull(),
});

export const member_poin_logs = sqliteTable("member_poin_logs", {
    id: integer("id").primaryKey(),
    member_id: integer("member_id").notNull(),
    penjualan_id: integer("penjualan_id"),
    tipe: text("tipe").notNull(),
    poin_delta: integer("poin_delta").notNull(),
    saldo_akhir: integer("saldo_akhir").notNull(),
    keterangan: text("keterangan"),
    user_id: integer("user_id"),
    created_ms: integer("created_ms").notNull(),
});

export const refund_penjualan = sqliteTable("refund_penjualan", {
    id: integer("id").primaryKey(),
    penjualan_id: integer("penjualan_id").notNull(),
    no_struk: text("no_struk").notNull(),
    kasir_id: integer("kasir_id").notNull(),
    kasir_nama: text("kasir_nama").notNull(),
    total_refund: integer("total_refund").notNull(),
    alasan: text("alasan").notNull(),
    supervisor_pin_used: integer("supervisor_pin_used").notNull().default(0),
    items_json: text("items_json").notNull(),
    tanggal_key: integer("tanggal_key").notNull(),
    created_ms: integer("created_ms").notNull(),
});

export const purchase_orders = sqliteTable("purchase_orders", {
    id: integer("id").primaryKey(),
    no_po: text("no_po").notNull(),
    supplier_id: integer("supplier_id").notNull(),
    status: text("status").notNull().default("draft"),
    metode_bayar: text("metode_bayar").notNull().default("tunai"),
    jatuh_tempo: text("jatuh_tempo"),
    total_estimasi: integer("total_estimasi").notNull().default(0),
    catatan: text("catatan"),
    user_id: integer("user_id").notNull(),
    created_ms: integer("created_ms").notNull(),
    modified_ms: integer("modified_ms").notNull(),
});

export const purchase_order_items = sqliteTable("purchase_order_items", {
    id: integer("id").primaryKey(),
    po_id: integer("po_id").notNull(),
    barang_id: integer("barang_id").notNull(),
    nama_barang: text("nama_barang").notNull(),
    satuan: text("satuan").notNull().default("pcs"),
    qty_pesan: real("qty_pesan").notNull(),
    qty_diterima: real("qty_diterima").notNull().default(0),
    harga_beli: integer("harga_beli").notNull().default(0),
});

export const gudang = sqliteTable("gudang", {
    id: integer("id").primaryKey(),
    kode_gudang: text("kode_gudang").notNull(),
    nama_gudang: text("nama_gudang").notNull(),
    alamat: text("alamat"),
    is_utama: integer("is_utama").notNull().default(0),
    created_ms: integer("created_ms").notNull(),
});

export const gudang_stok = sqliteTable("gudang_stok", {
    id: integer("id").primaryKey(),
    gudang_id: integer("gudang_id").notNull(),
    barang_id: integer("barang_id").notNull(),
    stok: real("stok").notNull().default(0),
    modified_ms: integer("modified_ms").notNull(),
});

export const transfer_stok = sqliteTable("transfer_stok", {
    id: integer("id").primaryKey(),
    no_transfer: text("no_transfer").notNull(),
    dari_gudang_id: integer("dari_gudang_id").notNull(),
    ke_gudang_id: integer("ke_gudang_id").notNull(),
    status: text("status").notNull().default("dikirim"),
    catatan: text("catatan"),
    user_id: integer("user_id").notNull(),
    created_ms: integer("created_ms").notNull(),
    received_ms: integer("received_ms"),
});

export const transfer_stok_items = sqliteTable("transfer_stok_items", {
    id: integer("id").primaryKey(),
    transfer_id: integer("transfer_id").notNull(),
    barang_id: integer("barang_id").notNull(),
    nama_barang: text("nama_barang").notNull(),
    satuan: text("satuan").notNull().default("pcs"),
    qty: real("qty").notNull(),
});