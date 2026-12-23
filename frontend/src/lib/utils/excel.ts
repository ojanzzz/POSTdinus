/**
 * POSTdinus - Excel Export Utility using SheetJS (xlsx)
 * Menghasilkan file .xlsx standar yang dapat dibuka di Microsoft Excel, LibreOffice Calc, dan Google Sheets.
 */

import * as XLSX from 'xlsx';
import { formatRupiah, formatNumber, formatDate, formatDateTime, formatTanggalIndo } from './format';

export interface StoreExportInfo {
  name?: string;
  nama_toko?: string;
  desc?: string;
  deskripsi_toko?: string;
  address?: string;
  alamat_toko?: string;
  phone_num?: string;
  telepon_toko?: string;
}

/**
 * Ekspor data riwayat transaksi Penjualan ke Excel (.xlsx)
 */
export function exportPenjualanToExcel(
  items: Array<{
    id: number;
    no_struk: string;
    nama_kasir: string | null;
    payment_method?: string;
    total_barang: number;
    total_harga_jual: number;
    created_ms: number;
  }>,
  store: StoreExportInfo,
  startDate: string,
  endDate: string
) {
  const storeName = store.nama_toko || store.name || 'POSTdinus';
  const storeDesc = store.deskripsi_toko || store.desc || 'Point of Sale System';
  const storeAddr = store.alamat_toko || store.address || '-';
  const storePhone = store.telepon_toko || store.phone_num || '-';
  const fileName = `Laporan_Penjualan_${storeName.replace(/[^a-zA-Z0-9]/g, '_')}_${startDate}_sd_${endDate}.xlsx`;

  // Header Baris Informasi Toko
  const sheetData: any[][] = [
    [storeName.toUpperCase()],
    [storeDesc],
    [`Alamat: ${storeAddr} | Telp: ${storePhone}`],
    [`LAPORAN TRANSAKSI PENJUALAN`],
    [`Periode: ${formatTanggalIndo(startDate)} s/d ${formatTanggalIndo(endDate)}`],
    [`Dicetak pada: ${formatDateTime(Date.now())}`],
    [], // Baris kosong pemisah
    ['No', 'No. Struk', 'Waktu Transaksi', 'Kasir', 'Metode Pembayaran', 'Jumlah Item (Qty)', 'Total Belanja (Rp)']
  ];

  let totalQty = 0;
  let totalOmzet = 0;
  let totalTunai = 0;
  let totalQris = 0;

  items.forEach((item, index) => {
    const qty = Number(item.total_barang) || 0;
    const nominal = Number(item.total_harga_jual) || 0;
    const method = (item.payment_method || 'cash').toLowerCase() === 'qris' ? 'QRIS' : 'Tunai';

    totalQty += qty;
    totalOmzet += nominal;
    if (method === 'QRIS') totalQris += nominal;
    else totalTunai += nominal;

    sheetData.push([
      index + 1,
      item.no_struk || `TRX-${item.id}`,
      formatDateTime(item.created_ms),
      item.nama_kasir || 'Kasir',
      method,
      qty,
      nominal
    ]);
  });

  // Baris Total
  sheetData.push([]);
  sheetData.push(['TOTAL KESELURUHAN', '', '', '', '', totalQty, totalOmzet]);
  sheetData.push(['Rincian Metode:', '', '', '', `Tunai: Rp ${totalTunai.toLocaleString('id-ID')}`, '', `QRIS: Rp ${totalQris.toLocaleString('id-ID')}`]);

  const ws = XLSX.utils.aoa_to_sheet(sheetData);

  // Set lebar kolom yang proporsional
  ws['!cols'] = [
    { wch: 6 },   // No
    { wch: 22 },  // No Struk
    { wch: 20 },  // Waktu
    { wch: 18 },  // Kasir
    { wch: 18 },  // Metode
    { wch: 18 },  // Qty
    { wch: 22 },  // Total Belanja
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Penjualan');

  XLSX.writeFile(wb, fileName);
}

/**
 * Ekspor data Pengeluaran Kas Toko ke Excel (.xlsx)
 */
export function exportPengeluaranToExcel(
  items: Array<{
    id: number;
    deskripsi: string;
    jumlah_uang: number;
    created_ms: number;
  }>,
  store: StoreExportInfo,
  startDate: string,
  endDate: string
) {
  const storeName = store.nama_toko || store.name || 'POSTdinus';
  const storeDesc = store.deskripsi_toko || store.desc || 'Point of Sale System';
  const storeAddr = store.alamat_toko || store.address || '-';
  const storePhone = store.telepon_toko || store.phone_num || '-';
  const fileName = `Laporan_Pengeluaran_${storeName.replace(/[^a-zA-Z0-9]/g, '_')}_${startDate}_sd_${endDate}.xlsx`;

  const sheetData: any[][] = [
    [storeName.toUpperCase()],
    [storeDesc],
    [`Alamat: ${storeAddr} | Telp: ${storePhone}`],
    [`LAPORAN PENGELUARAN OPERASIONAL KAS TOKO`],
    [`Periode: ${formatTanggalIndo(startDate)} s/d ${formatTanggalIndo(endDate)}`],
    [`Dicetak pada: ${formatDateTime(Date.now())}`],
    [],
    ['No', 'Tanggal & Waktu', 'Keperluan / Deskripsi Pengeluaran', 'Jumlah Pengeluaran (Rp)']
  ];

  let totalPengeluaran = 0;

  items.forEach((item, index) => {
    const nominal = Number(item.jumlah_uang) || 0;
    totalPengeluaran += nominal;

    sheetData.push([
      index + 1,
      formatDateTime(item.created_ms),
      item.deskripsi || 'Pengeluaran',
      nominal
    ]);
  });

  // Baris Total
  sheetData.push([]);
  sheetData.push(['TOTAL PENGELUARAN', '', `${items.length} Transaksi Pengeluaran`, totalPengeluaran]);

  const ws = XLSX.utils.aoa_to_sheet(sheetData);

  ws['!cols'] = [
    { wch: 6 },   // No
    { wch: 22 },  // Tanggal
    { wch: 45 },  // Deskripsi
    { wch: 24 },  // Jumlah
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Pengeluaran');

  XLSX.writeFile(wb, fileName);
}

/**
 * Ekspor data Laporan Ringkasan Keuangan Komprehensif ke Excel (.xlsx)
 */
export function exportLaporanKeuanganToExcel(
  summary: {
    totalOmzet: number;
    totalHpp: number;
    labaKotor: number;
    totalPengeluaran: number;
    labaBersih: number;
    marginPersen: string;
    totalTunai: number;
    totalQris: number;
    totalTransaksiPenjualan: number;
    totalBarangTerjual: number;
    totalTransaksiPengeluaran: number;
  },
  penjualanList: Array<{
    id: number;
    no_struk: string;
    total_barang: number;
    total_harga_modal: number;
    total_harga_jual: number;
    payment_method?: string;
    created_ms: number;
  }>,
  pengeluaranList: Array<{
    id: number;
    deskripsi: string;
    jumlah_uang: number;
    created_ms: number;
  }>,
  store: StoreExportInfo,
  startDate: string,
  endDate: string
) {
  const storeName = store.nama_toko || store.name || 'POSTdinus';
  const storeDesc = store.deskripsi_toko || store.desc || 'Point of Sale System';
  const storeAddr = store.alamat_toko || store.address || '-';
  const storePhone = store.telepon_toko || store.phone_num || '-';
  const fileName = `Laporan_Keuangan_${storeName.replace(/[^a-zA-Z0-9]/g, '_')}_${startDate}_sd_${endDate}.xlsx`;

  const wb = XLSX.utils.book_new();

  // SHEET 1: RINGKASAN KEUANGAN
  const summaryData: any[][] = [
    [storeName.toUpperCase()],
    [storeDesc],
    [`Alamat: ${storeAddr} | Telp: ${storePhone}`],
    [`LAPORAN LABA RUGI & RINGKASAN KEUANGAN`],
    [`Periode: ${formatTanggalIndo(startDate)} s/d ${formatTanggalIndo(endDate)}`],
    [`Dicetak pada: ${formatDateTime(Date.now())}`],
    [],
    ['KOMPONEN KEUANGAN', 'NILAI (RP)', 'KETERANGAN'],
    ['Total Penerimaan Penjualan (Omzet)', summary.totalOmzet, `${summary.totalTransaksiPenjualan} transaksi (${summary.totalBarangTerjual} item)`],
    ['Harga Pokok Penjualan (Modal Barang)', -summary.totalHpp, 'Total modal barang yang laku'],
    ['LABA KOTOR', summary.labaKotor, `Margin Keuntungan: ${summary.marginPersen}%`],
    ['Total Pengeluaran Toko (Beban Operasional)', -summary.totalPengeluaran, `${summary.totalTransaksiPengeluaran} pos pengeluaran`],
    ['LABA BERSIH (NET PROFIT)', summary.labaBersih, summary.labaBersih >= 0 ? 'Surplus / Untung' : 'Defisit / Rugi'],
    [],
    ['RINGKASAN METODE PEMBAYARAN', 'NILAI (RP)', 'PERSENTASE OMZET'],
    ['Tunai (Cash)', summary.totalTunai, summary.totalOmzet > 0 ? `${((summary.totalTunai / summary.totalOmzet) * 100).toFixed(1)}%` : '0%'],
    ['QRIS (Offline)', summary.totalQris, summary.totalOmzet > 0 ? `${((summary.totalQris / summary.totalOmzet) * 100).toFixed(1)}%` : '0%']
  ];

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryData);
  wsSummary['!cols'] = [
    { wch: 38 },
    { wch: 22 },
    { wch: 35 }
  ];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Ringkasan Laba Rugi');

  // SHEET 2: DATA PENJUALAN
  const penjualanSheetData: any[][] = [
    ['No', 'No. Struk', 'Waktu Transaksi', 'Metode', 'Total Item (Qty)', 'Modal HPP (Rp)', 'Total Omzet (Rp)', 'Laba Kotor (Rp)']
  ];
  penjualanList.forEach((p, idx) => {
    const modal = Number(p.total_harga_modal) || 0;
    const omzet = Number(p.total_harga_jual) || 0;
    penjualanSheetData.push([
      idx + 1,
      p.no_struk || `TRX-${p.id}`,
      formatDateTime(p.created_ms),
      (p.payment_method || 'cash').toLowerCase() === 'qris' ? 'QRIS' : 'Tunai',
      Number(p.total_barang) || 0,
      modal,
      omzet,
      omzet - modal
    ]);
  });
  const wsPenjualan = XLSX.utils.aoa_to_sheet(penjualanSheetData);
  wsPenjualan['!cols'] = [
    { wch: 6 },
    { wch: 22 },
    { wch: 20 },
    { wch: 12 },
    { wch: 16 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 }
  ];
  XLSX.utils.book_append_sheet(wb, wsPenjualan, 'Data Penjualan');

  // SHEET 3: DATA PENGELUARAN
  const pengeluaranSheetData: any[][] = [
    ['No', 'Tanggal & Waktu', 'Keperluan / Keterangan', 'Nominal (Rp)']
  ];
  pengeluaranList.forEach((e, idx) => {
    pengeluaranSheetData.push([
      idx + 1,
      formatDateTime(e.created_ms),
      e.deskripsi || 'Pengeluaran',
      Number(e.jumlah_uang) || 0
    ]);
  });
  const wsPengeluaran = XLSX.utils.aoa_to_sheet(pengeluaranSheetData);
  wsPengeluaran['!cols'] = [
    { wch: 6 },
    { wch: 22 },
    { wch: 45 },
    { wch: 22 }
  ];
  XLSX.utils.book_append_sheet(wb, wsPengeluaran, 'Data Pengeluaran');

  XLSX.writeFile(wb, fileName);
}


/**
 * Generic Excel Export helper for Analytics & Custom Reports
 */
export function exportToExcel(options: {
  filename: string;
  sheetName: string;
  columns: Array<{ header: string; key: string; width?: number }>;
  data: Array<Record<string, any>>;
}) {
  const wb = XLSX.utils.book_new();
  const rows: any[][] = [options.columns.map((c) => c.header)];
  for (const row of options.data) {
    rows.push(options.columns.map((c) => row[c.key] ?? ''));
  }
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = options.columns.map((c) => ({ wch: c.width || 18 }));
  XLSX.utils.book_append_sheet(wb, ws, options.sheetName || 'Data');
  XLSX.writeFile(wb, options.filename);
}
