<script lang="ts">
  import { CheckCircle2, Sparkles, Server, HardDrive, ShieldCheck } from 'lucide-svelte';
  import type { DatabaseConfig, DatabaseType } from '../types';

  interface Props {
    config: DatabaseConfig;
  }

  let { config = $bindable() }: Props = $props();

  function selectEngine(type: DatabaseType) {
    config.type = type;
    if (type === 'sqlite') {
      config.name = 'postdinus';
    } else if (type === 'mysql') {
      config.port = 3306;
      config.name = 'postdinus';
    } else if (type === 'postgresql') {
      config.port = 5432;
      config.name = 'postdinus';
    }
  }

  const engines: {
    type: DatabaseType;
    name: string;
    badge: string;
    badgeColor: string;
    desc: string;
    suitableFor: string;
    logo: string;
  }[] = [
    {
      type: 'sqlite',
      name: 'SQLite (Embedded)',
      badge: 'Rekomendasi Komputer Fresh',
      badgeColor: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
      desc: 'Database file lokal tanpa perlu instalasi aplikasi database server apapun. 100% siap pakai seketika, ringan, dan portabel.',
      suitableFor: 'Komputer kasir standalone / tanpa internet / toko baru',
      logo: '/img/sqlite.png',
    },
    {
      type: 'mysql',
      name: 'MySQL / MariaDB',
      badge: 'Multi-Kasir / Client-Server',
      badgeColor: 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20',
      desc: 'Database server untuk toko dengan banyak komputer kasir yang terhubung ke satu pusat data MySQL/MariaDB (XAMPP, Laragon, atau Cloud).',
      suitableFor: 'Toko dengan banyak komputer kasir / server lokal',
      logo: '/img/mysql.png',
    },
    {
      type: 'postgresql',
      name: 'PostgreSQL',
      badge: 'Enterprise Scalability',
      badgeColor: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20',
      desc: 'Database relasional tingkat lanjut untuk pengelolaan volume data besar dan integrasi sistem backend perusahaan.',
      suitableFor: 'Bisnis skala menengah ke atas dengan server terdedikasi',
      logo: '/img/postgresql.svg',
    },
  ];
</script>

<div class="space-y-6 text-ink">
  <!-- Title Header -->
  <div class="space-y-1.5 border-b border-line pb-4">
    <div class="flex items-center gap-2">
      <h2 class="text-xl font-bold text-ink tracking-tight">Pilih Mesin Basis Data</h2>
    </div>
    <p class="text-sm text-ink-muted leading-relaxed">
      Tentukan jenis database yang digunakan untuk menyimpan produk, stok, dan transaksi penjualan POSTdinus.
    </p>
  </div>

  <!-- Engine Selection Cards Matrix -->
  <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
    {#each engines as engine}
      {@const isSelected = config.type === engine.type}

      <button
        type="button"
        onclick={() => selectEngine(engine.type)}
        class="p-5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between select-none relative overflow-hidden {isSelected ? 'border-brand bg-brand-soft/30 ring-2 ring-brand/30 shadow-md' : 'border-line bg-surface hover:bg-subtle/50'}"
      >
        <div class="space-y-4">
          <!-- Logo, Badge, & Selection Indicator -->
          <div class="flex items-start justify-between gap-2">
            <div class="w-12 h-12 rounded-xl border border-line bg-surface p-2 flex items-center justify-center shrink-0 shadow-xs">
              <img src={engine.logo} alt={engine.name} class="w-full h-full object-contain" />
            </div>

            <div class="flex items-center gap-2">
              {#if isSelected}
                <CheckCircle2 class="w-6 h-6 text-brand shrink-0" />
              {:else}
                <div class="w-5 h-5 rounded-full border border-line"></div>
              {/if}
            </div>
          </div>

          <!-- Badge Category -->
          <div>
            <span class="inline-block text-[10px] font-bold px-2 py-0.5 rounded-full border {engine.badgeColor}">
              {engine.badge}
            </span>
          </div>

          <!-- Engine Title & Description -->
          <div class="space-y-1.5">
            <h3 class="font-bold text-ink text-base">
              {engine.name}
            </h3>
            <p class="text-xs sm:text-sm text-ink-muted leading-relaxed">
              {engine.desc}
            </p>
          </div>
        </div>

        <!-- Target Topology Footer -->
        <div class="pt-3.5 mt-4 border-t border-line text-xs text-ink-faint flex items-center gap-1.5">
          <HardDrive class="w-3.5 h-3.5 opacity-60 shrink-0" />
          <span>{engine.suitableFor}</span>
        </div>
      </button>
    {/each}
  </div>

  <!-- Info Callout Banner for Chosen Engine -->
  {#if config.type === 'sqlite'}
    <div class="p-4 rounded-xl border border-emerald-500/20 bg-emerald-500/5 text-xs text-ink flex items-start gap-3">
      <ShieldCheck class="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
      <div>
        <p class="font-bold text-emerald-700 dark:text-emerald-400">Pilihan Terbaik untuk Komputer Fresh / Baru:</p>
        <p class="text-ink-muted mt-0.5">
          Dengan <strong>SQLite</strong>, Anda tidak perlu mengunduh atau menginstal aplikasi database (seperti XAMPP atau MySQL). Seluruh database tersimpan di dalam folder aplikasi (<code class="bg-surface px-1 py-0.5 rounded border border-line">database/postdinus.db</code>) dan dapat langsung digunakan seketika.
        </p>
      </div>
    </div>
  {:else if config.type === 'mysql'}
    <div class="p-4 rounded-xl border border-sky-500/20 bg-sky-500/5 text-xs text-ink flex items-start gap-3">
      <Server class="w-5 h-5 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
      <div>
        <p class="font-bold text-sky-700 dark:text-sky-400">Memerlukan Server MySQL / MariaDB yang Aktif:</p>
        <p class="text-ink-muted mt-0.5">
          Pastikan layanan MySQL sudah berjalan di komputer ini atau di server jaringan toko Anda (misal via XAMPP, Laragon, atau MySQL Service). POSTdinus akan <strong>otomatis membuat database baru</strong> jika database belum ada di server MySQL Anda.
        </p>
      </div>
    </div>
  {/if}
</div>
