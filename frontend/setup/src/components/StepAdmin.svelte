<script lang="ts">
  import { 
    Eye, 
    EyeOff, 
    AlertCircle,
    UserCheck,
    UserPlus,
    Shield,
    ShoppingBag,
    Package
  } from 'lucide-svelte';
  import type { AdminConfig } from '../types';

  interface Props {
    config: AdminConfig;
    onNext?: () => void;
    onBack?: () => void;
  }

  let { config = $bindable(), onNext, onBack }: Props = $props();

  if (!config.employee) {
    config.employee = {
      enabled: false,
      full_name: '',
      username: '',
      password: '',
      confirm_password: '',
      role_id: 2, // 2: Karyawan, 3: Kasir
    };
  }

  let showPass = $state(false);
  let showConfirmPass = $state(false);
  let showEmpPass = $state(false);
  let showEmpConfirmPass = $state(false);

  let fieldErrors = $state<{
    full_name?: string;
    username?: string;
    password?: string;
    confirm_password?: string;
    emp_full_name?: string;
    emp_username?: string;
    emp_password?: string;
    emp_confirm_password?: string;
  }>({});

  export function proceed(): boolean {
    fieldErrors = {};
    let hasError = false;

    // Full name check
    if (!config.full_name?.trim()) {
      fieldErrors.full_name = 'Nama lengkap pengelola wajib diisi.';
      hasError = true;
    }

    // Username check
    if (!config.username?.trim()) {
      fieldErrors.username = 'Nama pengguna (username) wajib diisi.';
      hasError = true;
    } else if (/\s/.test(config.username)) {
      fieldErrors.username = 'Username tidak boleh mengandung spasi.';
      hasError = true;
    } else if (config.username.trim().length < 3) {
      fieldErrors.username = 'Username minimal 3 karakter.';
      hasError = true;
    } else if (!/^[a-zA-Z0-9._-]+$/.test(config.username.trim())) {
      fieldErrors.username = 'Username hanya boleh berisi karakter alfanumerik, titik (.), strip (-), dan garis bawah (_).';
      hasError = true;
    }

    // Password check
    if (!config.password) {
      fieldErrors.password = 'Kata sandi wajib diisi.';
      hasError = true;
    } else if (config.password.length < 6) {
      fieldErrors.password = 'Kata sandi minimal 6 karakter demi keamanan.';
      hasError = true;
    }

    // Confirm password check
    if (!config.confirm_password) {
      fieldErrors.confirm_password = 'Harap konfirmasi kata sandi.';
      hasError = true;
    } else if (config.password !== config.confirm_password) {
      fieldErrors.confirm_password = 'Konfirmasi kata sandi tidak cocok dengan kata sandi.';
      hasError = true;
    }

    // Optional Employee Account Validation (Only if enabled)
    if (config.employee?.enabled) {
      if (!config.employee.username?.trim()) {
        fieldErrors.emp_username = 'Nama pengguna staf/kasir wajib diisi.';
        hasError = true;
      } else if (/\s/.test(config.employee.username)) {
        fieldErrors.emp_username = 'Username staf tidak boleh mengandung spasi.';
        hasError = true;
      } else if (config.employee.username.trim().length < 3) {
        fieldErrors.emp_username = 'Username staf minimal 3 karakter.';
        hasError = true;
      } else if (config.employee.username.trim().toLowerCase() === config.username?.trim().toLowerCase()) {
        fieldErrors.emp_username = 'Username staf tidak boleh sama dengan username admin.';
        hasError = true;
      }

      if (!config.employee.password) {
        fieldErrors.emp_password = 'Kata sandi staf wajib diisi.';
        hasError = true;
      } else if (config.employee.password.length < 6) {
        fieldErrors.emp_password = 'Kata sandi staf minimal 6 karakter demi keamanan.';
        hasError = true;
      }

      if (!config.employee.confirm_password) {
        fieldErrors.emp_confirm_password = 'Harap konfirmasi kata sandi staf.';
        hasError = true;
      } else if (config.employee.password !== config.employee.confirm_password) {
        fieldErrors.emp_confirm_password = 'Konfirmasi kata sandi staf tidak cocok.';
        hasError = true;
      }
    }

    if (hasError) {
      return false;
    }

    onNext?.();
    return true;
  }
</script>

<div class="space-y-6 text-ink">
  <!-- Title Header -->
  <div class="space-y-1.5 border-b border-line pb-4">
    <h2 class="text-xl font-bold text-ink tracking-tight">Akun Administrator Utama</h2>
    <p class="text-sm text-ink-muted leading-relaxed">
      Akun ini digunakan untuk login sebagai pemilik / superadmin ke seluruh fitur POSTdinus.
    </p>
  </div>

  <!-- Form Fields Panel (Admin) -->
  <div class="p-6 rounded-2xl border border-line bg-surface space-y-4">
    <!-- Full Name -->
    <div>
      <label for="admin-fullname" class="block text-sm font-semibold text-ink mb-2">
        Nama Lengkap Pemilik / Pengelola <span class="text-danger">*</span>
      </label>
      <input
        id="admin-fullname"
        type="text"
        bind:value={config.full_name}
        placeholder="Contoh: Budi Santoso"
        oninput={() => { fieldErrors.full_name = undefined; }}
        class="w-full px-4 py-2.5 rounded-xl border text-sm text-ink transition-colors focus:outline-hidden focus:border-brand focus:ring-1 focus:ring-brand/30 {fieldErrors.full_name ? 'border-danger bg-danger/5 text-danger' : 'border-line bg-surface'}"
      />
      {#if fieldErrors.full_name}
        <div class="flex items-center gap-1.5 text-xs sm:text-sm text-danger mt-1.5">
          <AlertCircle class="w-4 h-4 shrink-0" />
          <span>{fieldErrors.full_name}</span>
        </div>
      {/if}
    </div>

    <!-- Username -->
    <div>
      <label for="admin-username" class="block text-sm font-semibold text-ink mb-2">
        Nama Pengguna (Username) <span class="text-danger">*</span>
      </label>
      <input
        id="admin-username"
        type="text"
        bind:value={config.username}
        placeholder="admin"
        autocomplete="username"
        oninput={() => { fieldErrors.username = undefined; }}
        class="w-full px-4 py-2.5 rounded-xl border text-sm text-ink transition-colors focus:outline-hidden focus:border-brand focus:ring-1 focus:ring-brand/30 {fieldErrors.username ? 'border-danger bg-danger/5 text-danger' : 'border-line bg-surface'}"
      />
      {#if fieldErrors.username}
        <div class="flex items-center gap-1.5 text-xs sm:text-sm text-danger mt-1.5">
          <AlertCircle class="w-4 h-4 shrink-0" />
          <span>{fieldErrors.username}</span>
        </div>
      {:else}
        <p class="text-xs sm:text-sm text-ink-faint mt-1.5">
          Minimal 3 karakter tanpa spasi.
        </p>
      {/if}
    </div>

    <!-- Passwords Grid -->
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-line">
      <!-- Password -->
      <div>
        <label for="admin-password" class="block text-sm font-semibold text-ink mb-2">
          Kata Sandi <span class="text-danger">*</span>
        </label>
        <div class="relative">
          <input
            id="admin-password"
            type={showPass ? 'text' : 'password'}
            bind:value={config.password}
            placeholder="Minimal 6 karakter"
            autocomplete="new-password"
            oninput={() => { fieldErrors.password = undefined; }}
            class="w-full px-4 py-2.5 pr-12 rounded-xl border text-sm text-ink transition-colors focus:outline-hidden focus:border-brand focus:ring-1 focus:ring-brand/30 {fieldErrors.password ? 'border-danger bg-danger/5 text-danger' : 'border-line bg-surface'}"
          />
          <button
            type="button"
            onclick={() => showPass = !showPass}
            class="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink p-1 rounded-lg transition-colors cursor-pointer"
            title={showPass ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
          >
            {#if showPass}
              <EyeOff class="w-4 h-4" />
            {:else}
              <Eye class="w-4 h-4" />
            {/if}
          </button>
        </div>
        {#if fieldErrors.password}
          <div class="flex items-center gap-1.5 text-xs sm:text-sm text-danger mt-1.5">
            <AlertCircle class="w-4 h-4 shrink-0" />
            <span>{fieldErrors.password}</span>
          </div>
        {/if}
      </div>

      <!-- Confirm Password -->
      <div>
        <label for="admin-confirm-password" class="block text-sm font-semibold text-ink mb-2">
          Konfirmasi Kata Sandi <span class="text-danger">*</span>
        </label>
        <div class="relative">
          <input
            id="admin-confirm-password"
            type={showConfirmPass ? 'text' : 'password'}
            bind:value={config.confirm_password}
            placeholder="Ketik ulang kata sandi"
            autocomplete="new-password"
            oninput={() => { fieldErrors.confirm_password = undefined; }}
            class="w-full px-4 py-2.5 pr-12 rounded-xl border text-sm text-ink transition-colors focus:outline-hidden focus:border-brand focus:ring-1 focus:ring-brand/30 {fieldErrors.confirm_password ? 'border-danger bg-danger/5 text-danger' : 'border-line bg-surface'}"
          />
          <button
            type="button"
            onclick={() => showConfirmPass = !showConfirmPass}
            class="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink p-1 rounded-lg transition-colors cursor-pointer"
            title={showConfirmPass ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
          >
            {#if showConfirmPass}
              <EyeOff class="w-4 h-4" />
            {:else}
              <Eye class="w-4 h-4" />
            {/if}
          </button>
        </div>
        {#if fieldErrors.confirm_password}
          <div class="flex items-center gap-1.5 text-xs sm:text-sm text-danger mt-1.5">
            <AlertCircle class="w-4 h-4 shrink-0" />
            <span>{fieldErrors.confirm_password}</span>
          </div>
        {/if}
      </div>
    </div>
  </div>

  <!-- Optional Employee Section (Bisa diisi atau di-skip) -->
  <div class="p-6 rounded-2xl border border-line bg-surface space-y-4">
    <div class="flex items-start justify-between gap-4">
      <div class="flex items-center gap-3">
        <div class="w-9 h-9 rounded-xl bg-brand/10 border border-brand/20 flex items-center justify-center text-brand shrink-0">
          <UserPlus class="w-5 h-5" />
        </div>
        <div>
          <h3 class="text-base font-bold text-ink">Tambah Akun Karyawan / Kasir</h3>
          <p class="text-xs text-ink-muted">Opsional — dapat dilewati (skip) atau didaftarkan sekarang.</p>
        </div>
      </div>

      <!-- Toggle Switch -->
      <label class="relative inline-flex items-center cursor-pointer shrink-0 mt-1">
        <input
          type="checkbox"
          checked={config.employee?.enabled ?? false}
          onchange={(e) => {
            if (config.employee) {
              config.employee.enabled = (e.target as HTMLInputElement).checked;
              if (!config.employee.enabled) {
                fieldErrors.emp_username = undefined;
                fieldErrors.emp_password = undefined;
                fieldErrors.emp_confirm_password = undefined;
              }
            }
          }}
          class="sr-only peer"
        />
        <div class="w-11 h-6 bg-line peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-line after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-brand"></div>
      </label>
    </div>

    {#if !config.employee?.enabled}
      <div class="p-4 rounded-xl bg-subtle border border-line flex items-center justify-between gap-3 text-xs text-ink-muted">
        <span>Akun staf dilewati (skip). Anda tetap dapat menambahkan karyawan atau kasir nanti di menu Users.</span>
        <button
          type="button"
          onclick={() => {
            if (config.employee) config.employee.enabled = true;
          }}
          class="font-semibold text-brand hover:underline shrink-0"
        >
          + Buat Sekarang
        </button>
      </div>
    {:else}
      <!-- Expanded Employee Form -->
      <div class="pt-3 border-t border-line space-y-4 animate-in fade-in duration-200">
        <!-- Role Selector Pill -->
        <div>
          <span class="block text-xs font-semibold text-ink-muted uppercase tracking-wider mb-2">
            Pilih Peran / Hak Akses Staf
          </span>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onclick={() => { if (config.employee) config.employee.role_id = 2; }}
              class="flex items-start gap-3 p-3.5 rounded-xl border text-left transition-all cursor-pointer {config.employee.role_id === 2 ? 'border-brand bg-brand/5 ring-1 ring-brand' : 'border-line bg-surface hover:bg-subtle'}"
            >
              <div class="w-8 h-8 rounded-lg {config.employee.role_id === 2 ? 'bg-brand text-white' : 'bg-subtle text-ink-muted'} flex items-center justify-center shrink-0">
                <Package class="w-4 h-4" />
              </div>
              <div class="min-w-0">
                <div class="text-sm font-bold text-ink">Karyawan Toko</div>
                <div class="text-xs text-ink-muted">Akses: Dashboard, Kasir, dan Manajemen Barang.</div>
              </div>
            </button>

            <button
              type="button"
              onclick={() => { if (config.employee) config.employee.role_id = 3; }}
              class="flex items-start gap-3 p-3.5 rounded-xl border text-left transition-all cursor-pointer {config.employee.role_id === 3 ? 'border-brand bg-brand/5 ring-1 ring-brand' : 'border-line bg-surface hover:bg-subtle'}"
            >
              <div class="w-8 h-8 rounded-lg {config.employee.role_id === 3 ? 'bg-brand text-white' : 'bg-subtle text-ink-muted'} flex items-center justify-center shrink-0">
                <ShoppingBag class="w-4 h-4" />
              </div>
              <div class="min-w-0">
                <div class="text-sm font-bold text-ink">Kasir Saja</div>
                <div class="text-xs text-ink-muted">Akses: Transaksi kasir POS penjualan saja.</div>
              </div>
            </button>
          </div>
        </div>

        <!-- Full Name -->
        <div>
          <label for="emp-fullname" class="block text-sm font-semibold text-ink mb-1.5">
            Nama Lengkap Staf
          </label>
          <input
            id="emp-fullname"
            type="text"
            bind:value={config.employee.full_name}
            placeholder="Contoh: Rina Anggraini"
            class="w-full px-4 py-2.5 rounded-xl border border-line bg-surface text-sm text-ink transition-colors focus:outline-hidden focus:border-brand focus:ring-1 focus:ring-brand/30"
          />
        </div>

        <!-- Username -->
        <div>
          <label for="emp-username" class="block text-sm font-semibold text-ink mb-1.5">
            Username Staf <span class="text-danger">*</span>
          </label>
          <input
            id="emp-username"
            type="text"
            bind:value={config.employee.username}
            placeholder="karyawan"
            autocomplete="username"
            oninput={() => { fieldErrors.emp_username = undefined; }}
            class="w-full px-4 py-2.5 rounded-xl border text-sm text-ink transition-colors focus:outline-hidden focus:border-brand focus:ring-1 focus:ring-brand/30 {fieldErrors.emp_username ? 'border-danger bg-danger/5 text-danger' : 'border-line bg-surface'}"
          />
          {#if fieldErrors.emp_username}
            <div class="flex items-center gap-1.5 text-xs text-danger mt-1.5">
              <AlertCircle class="w-4 h-4 shrink-0" />
              <span>{fieldErrors.emp_username}</span>
            </div>
          {/if}
        </div>

        <!-- Passwords Grid -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <!-- Password -->
          <div>
            <label for="emp-password" class="block text-sm font-semibold text-ink mb-1.5">
              Kata Sandi Staf <span class="text-danger">*</span>
            </label>
            <div class="relative">
              <input
                id="emp-password"
                type={showEmpPass ? 'text' : 'password'}
                bind:value={config.employee.password}
                placeholder="Minimal 6 karakter"
                autocomplete="new-password"
                oninput={() => { fieldErrors.emp_password = undefined; }}
                class="w-full px-4 py-2.5 pr-12 rounded-xl border text-sm text-ink transition-colors focus:outline-hidden focus:border-brand focus:ring-1 focus:ring-brand/30 {fieldErrors.emp_password ? 'border-danger bg-danger/5 text-danger' : 'border-line bg-surface'}"
              />
              <button
                type="button"
                onclick={() => showEmpPass = !showEmpPass}
                class="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink p-1 rounded-lg transition-colors cursor-pointer"
                title={showEmpPass ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
              >
                {#if showEmpPass}
                  <EyeOff class="w-4 h-4" />
                {:else}
                  <Eye class="w-4 h-4" />
                {/if}
              </button>
            </div>
            {#if fieldErrors.emp_password}
              <div class="flex items-center gap-1.5 text-xs text-danger mt-1.5">
                <AlertCircle class="w-4 h-4 shrink-0" />
                <span>{fieldErrors.emp_password}</span>
              </div>
            {/if}
          </div>

          <!-- Confirm Password -->
          <div>
            <label for="emp-confirm-password" class="block text-sm font-semibold text-ink mb-1.5">
              Konfirmasi Kata Sandi Staf <span class="text-danger">*</span>
            </label>
            <div class="relative">
              <input
                id="emp-confirm-password"
                type={showEmpConfirmPass ? 'text' : 'password'}
                bind:value={config.employee.confirm_password}
                placeholder="Ketik ulang kata sandi staf"
                autocomplete="new-password"
                oninput={() => { fieldErrors.emp_confirm_password = undefined; }}
                class="w-full px-4 py-2.5 pr-12 rounded-xl border text-sm text-ink transition-colors focus:outline-hidden focus:border-brand focus:ring-1 focus:ring-brand/30 {fieldErrors.emp_confirm_password ? 'border-danger bg-danger/5 text-danger' : 'border-line bg-surface'}"
              />
              <button
                type="button"
                onclick={() => showEmpConfirmPass = !showEmpConfirmPass}
                class="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink p-1 rounded-lg transition-colors cursor-pointer"
                title={showEmpConfirmPass ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
              >
                {#if showEmpConfirmPass}
                  <EyeOff class="w-4 h-4" />
                {:else}
                  <Eye class="w-4 h-4" />
                {/if}
              </button>
            </div>
            {#if fieldErrors.emp_confirm_password}
              <div class="flex items-center gap-1.5 text-xs text-danger mt-1.5">
                <AlertCircle class="w-4 h-4 shrink-0" />
                <span>{fieldErrors.emp_confirm_password}</span>
              </div>
            {/if}
          </div>
        </div>

        <div class="flex justify-end pt-1">
          <button
            type="button"
            onclick={() => {
              if (config.employee) config.employee.enabled = false;
            }}
            class="text-xs text-ink-muted hover:text-danger hover:underline cursor-pointer"
          >
            Batalkan & Lewati Langkah Staf (Skip)
          </button>
        </div>
      </div>
    {/if}
  </div>
</div>
