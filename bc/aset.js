/* Kartu 22 "Asset Alat dan Kendaraan" — daftar aset kendaraan, alat berat, dan aval/scrap PT. Armada Hada Graha (satu daftar untuk semua basecamp).
   Data awal dari sheet Data Umum Kendaraan & Alat Berat (1uV9WIp9…, per 30 April 2026) lewat deploy-ahg/sheet-import/aset.py.
   Disimpan sebagai dokumen kind 'param' id prmAset… di data Basecamp Bawen (bc_sync / bc_put p_bc 'Bawen'); mengubah wajib kata sandi edit (dicek server).
   Semua kolom bisa difilter: cari, jenis, kategori, merek, tahun, lokasi, kondisi, BPKB, status pajak, status STNK, status aset; kolom tabel bisa diurutkan. */
'use strict';
ICONS.aset = '<path d="M2.5 16.5V9.5h9v7"/><path d="M11.5 11.5h4l3 3v2h-7"/><circle cx="6" cy="17.5" r="1.8"/><circle cx="15.5" cy="17.5" r="1.8"/><path d="M4 9.5 6.5 5h3l1 4.5"/><path d="M14.5 8.5 19 4l2.5 2.5"/>';
ICONS.dl = ICONS.dl || '<path d="M12 4v12"/><path d="m7 11 5 5 5-5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>';
ICONS.sortud = '<path d="m8 9 4-4 4 4M8 15l4 4 4-4"/>';

const AST_PRE = 'prmAset', AST_META = 'prmAsetMeta', AST_LS = 'ahgbc.aset';
const AST = { docs: new Map(), seq: 0, busy: false, at: 0, err: '', loaded: false, ctl: null };
const AST_JENIS = ['Kendaraan', 'Alat Berat', 'Aval / Scrap'];
const AST_KOND = ['Jalan', 'Hidup', 'Rusak Sedang', 'Rusak Berat', 'Belum Dicek', 'Scrap'];
const AST_TABS = [{ k: 'semua', t: 'Semua Aset' }, { k: 'kend', t: 'Kendaraan' }, { k: 'alat', t: 'Alat Berat' }, { k: 'surat', t: 'Pajak & STNK' }, { k: 'jual', t: 'Usulan Dijual' }, { k: 'rekap', t: 'Rekap Kategori' }];
// filter yang tampil di tiap tab (filter yang tidak tampil tidak dipakai)
const AST_FK = {
  semua: ['jenis', 'kat', 'merk', 'tahun', 'lokasi', 'kondisi', 'bpkb', 'pajak', 'stnk', 'aksi'],
  kend: ['kat', 'merk', 'tahun', 'lokasi', 'kondisi', 'bpkb', 'pajak', 'stnk', 'aksi'],
  alat: ['kat', 'merk', 'tahun', 'lokasi', 'kondisi', 'aksi'],
  surat: ['kat', 'merk', 'tahun', 'lokasi', 'kondisi', 'bpkb', 'pajak', 'stnk'],
  jual: ['jenis', 'kat', 'merk', 'tahun', 'lokasi', 'kondisi', 'bpkb', 'aksi'],
  rekap: ['jenis', 'kat', 'merk', 'tahun', 'lokasi', 'kondisi', 'bpkb', 'aksi']
};
const AST_FL = { jenis: 'Semua jenis', kat: 'Semua kategori', merk: 'Semua merek / tipe', tahun: 'Semua tahun', lokasi: 'Semua lokasi', kondisi: 'Semua kondisi', bpkb: 'Semua lokasi BPKB', pajak: 'Semua status pajak', stnk: 'Semua status STNK', aksi: 'Semua status aset' };
const AST_DEF = { tab: 'semua', q: '', jenis: '', kat: '', merk: '', tahun: '', lokasi: '', kondisi: '', bpkb: '', pajak: '', stnk: '', aksi: '', sort: '', dir: 1 };

/* ---------- data (dokumen Bawen, sama untuk semua basecamp) ---------- */
function astLoadLs() { if (AST.loaded) return; AST.loaded = true; const c = lsGet(AST_LS, null); if (c && Array.isArray(c.docs)) { c.docs.forEach(d => AST.docs.set(d.id, d)); AST.seq = c.seq || 0; } }
async function astSync(force) {
  astLoadLs();
  if (AST.busy || !S.token || (!force && Date.now() - AST.at < 20e3)) return;
  AST.busy = true; let changed = false;
  try {
    let more = true, guard = 0;
    while (more && guard++ < 20) {
      const r = await rpc('bw_sync', { p_token: S.token, p_bc: 'Bawen', p_since: AST.seq });
      if (r && r.err === 'auth') { authLost(); return; }
      if (!r || r.err) throw new Error(r && r.err || 'server');
      (r.docs || []).forEach(d => { if (String(d.id).startsWith(AST_PRE)) { AST.docs.set(d.id, d); changed = true; } });
      AST.seq = Math.max(AST.seq, r.seq || 0); more = r.more;
    }
    AST.err = ''; AST.at = Date.now();
    lsSet(AST_LS, { seq: AST.seq, docs: [...AST.docs.values()] });
  } catch (e) { AST.err = 'Belum dapat memuat data aset. Periksa koneksi internet.'; changed = true; }
  finally { AST.busy = false; }
  if ((changed || force) && APP.route === 'aset' && AST.ctl) { AST.ctl.drawFilter(); AST.ctl.fill(); }
}
setInterval(() => { if (APP.route === 'aset' && !document.hidden && S.token && Date.now() - AST.at > 30e3) astSync(); }, 10e3);
const astMeta = () => { const d = AST.docs.get(AST_META); return d && !d.del ? d.data || {} : {}; };
function astAll() {
  astLoadLs();
  return [...AST.docs.values()].filter(d => !d.del && d.data && d.data.aset).map(d => Object.assign({}, d.data, { id: d.id, _by: d.by, _at: d.at }));
}
async function astPut(docs) {
  const r = await rpc('bw_put', { p_token: S.token, p_bc: 'Bawen', p_docs: docs.map(d => ({ id: d.id, kind: 'param', data: d.data, del: !!d.del })) });
  if (r && r.err === 'auth') { authLost(); throw new Error('sesi berakhir'); }
  if (!r || r.err) throw new Error(r && r.err === 'big' ? 'data terlalu besar' : (r && r.err) || 'server');
  if (r.rej && r.rej.length) { EDITK.until = 0; throw new Error('kunci'); }
  docs.forEach(d => AST.docs.set(d.id, Object.assign({}, AST.docs.get(d.id), { id: d.id, kind: 'param', data: d.data, del: !!d.del, by: S.user ? S.user.name : '', at: new Date().toISOString() })));
  lsSet(AST_LS, { seq: AST.seq, docs: [...AST.docs.values()] });
  astSync(true);
}
async function astSave(docs) {
  for (let i = 0; i < 2; i++) {
    try { await astPut(docs); return true; } catch (e) {
      if (e.message === 'kunci' && i === 0) { if (!await editGate('Asset Alat dan Kendaraan')) return false; continue; }
      toast(e.message === 'kunci' ? 'Perubahan ditolak: perlu kata sandi edit' : /fetch|network|HTTP/i.test(e.message) ? 'Tidak dapat terhubung ke server. Perubahan belum tersimpan.' : 'Gagal menyimpan: ' + e.message, 'err'); return false;
    }
  }
  return false;
}

/* ---------- nilai turunan ---------- */
const astDays = t => Math.round((Date.parse(t) - Date.parse(today())) / 864e5);
function astDue(t) {
  if (!t) return { k: 'none', t: 'Belum ada data', tone: 'mute' };
  const d = astDays(t);
  if (!isFinite(d)) return { k: 'none', t: 'Belum ada data', tone: 'mute' };
  if (d < 0) return { k: 'lewat', t: 'Lewat ' + num(-d) + ' hari', tone: 'bad', d };
  if (d <= 30) return { k: 'segera', t: d ? d + ' hari lagi' : 'Hari ini', tone: 'warn', d };
  return { k: 'aktif', t: 'Aktif', tone: 'ok', d };
}
const AST_DUEF = [['lewat', 'Lewat jatuh tempo'], ['segera', 'Jatuh tempo ≤ 30 hari'], ['aktif', 'Masih aktif'], ['none', 'Belum ada data']];
const astKTone = k => ({ Jalan: 'ok', Hidup: 'ok', 'Rusak Sedang': 'warn', 'Rusak Berat': 'bad', 'Belum Dicek': 'info', Scrap: 'mute' }[k] || 'mute');
const astBaik = r => r.kondisi === 'Jalan' || r.kondisi === 'Hidup';
const astRusak = r => /^Rusak/.test(r.kondisi || '');
const astAksi = r => r.aksi || 'Dipakai';
const astATone = a => ({ 'Usulan dijual': 'warn', Terjual: 'mute', Dipakai: 'ok' }[a] || '');
const astNama = r => [r.merk, r.tipe].filter(Boolean).join(' ');
const astUmur = r => r.tahun ? new Date().getFullYear() - (+r.tahun) : '';
const astKendAktif = r => r.jenis === 'Kendaraan' && r.aksi !== 'Terjual';
function astVal(r, k) {
  switch (k) {
    case 'merk': return astNama(r) || '';
    case 'tahun': return r.tahun ? String(r.tahun) : '';
    case 'pajak': return r.jenis === 'Kendaraan' ? astDue(r.pajakTgl).k : '';
    case 'stnk': return r.jenis === 'Kendaraan' ? astDue(r.stnkTgl).k : '';
    case 'aksi': return astAksi(r);
    default: return r[k] || '';
  }
}

/* ---------- filter ---------- */
function astBase(tab) {
  const a = astAll();
  if (tab === 'kend') return a.filter(r => r.jenis === 'Kendaraan');
  if (tab === 'alat') return a.filter(r => r.jenis === 'Alat Berat');
  if (tab === 'surat') return a.filter(astKendAktif);
  if (tab === 'jual') return a.filter(r => r.aksi === 'Usulan dijual' || r.aksi === 'Terjual');
  return a;
}
function astMatchQ(r, q) {
  if (!q) return true;
  const hay = [r.jenis, r.kat, r.merk, r.tipe, r.nopol, r.lamb, r.tahun, r.lokasi, r.kondisi, r.bpkb, astAksi(r), r.penawaran, r.ket, r.pajakKet, r.stnkKet].join(' ').toLowerCase(), flat = hay.replace(/[\s-]/g, '');
  return q.toLowerCase().split(/\s+/).filter(Boolean).every(t => hay.includes(t) || flat.includes(t.replace(/-/g, '')));
}
function astRows(st, skip) { // skip = kunci filter yang diabaikan (untuk daftar pilihan)
  const keys = AST_FK[st.tab] || AST_FK.semua;
  return astBase(st.tab).filter(r => keys.every(k => k === skip || !st[k] || astVal(r, k) === st[k]) && astMatchQ(r, st.q));
}
function astOpts(st, k) {
  const c = new Map();
  astRows(st, k).forEach(r => { const v = astVal(r, k); if (v) c.set(v, (c.get(v) || 0) + 1); });
  let list = [...c.keys()];
  if (k === 'pajak' || k === 'stnk') list = AST_DUEF.map(x => x[0]).filter(v => c.has(v));
  else if (k === 'kondisi') list.sort((a, b) => (AST_KOND.indexOf(a) + 1 || 99) - (AST_KOND.indexOf(b) + 1 || 99));
  else if (k === 'jenis') list.sort((a, b) => AST_JENIS.indexOf(a) - AST_JENIS.indexOf(b));
  else if (k === 'tahun') list.sort((a, b) => b - a);
  else if (k === 'aksi') list.sort((a, b) => ['Dipakai', 'Usulan dijual', 'Terjual'].indexOf(a) - ['Dipakai', 'Usulan dijual', 'Terjual'].indexOf(b));
  else list.sort((a, b) => a.localeCompare(b, 'id', { numeric: true }));
  const lbl = v => (k === 'pajak' || k === 'stnk') ? (AST_DUEF.find(x => x[0] === v) || [v, v])[1] : k === 'aksi' && v === 'Dipakai' ? 'Aset dipakai' : v;
  if (st[k] && !c.has(st[k])) list.unshift(st[k]);
  return '<select data-fk="' + k + '" class="' + (st[k] ? 'astf-on' : '') + '" aria-label="' + esc(AST_FL[k]) + '"><option value="">' + esc(AST_FL[k]) + '</option>' +
    list.map(v => '<option value="' + esc(v) + '"' + (st[k] === v ? ' selected' : '') + '>' + esc(lbl(v)) + ' (' + num(c.get(v) || 0) + ')</option>').join('') + '</select>';
}
function astFilter(st) {
  if (st._lt !== st.tab) { if (st._lt) { st.sort = ''; st.dir = 1; } st._lt = st.tab; } // ganti tab → urutan bawaan tab
  const keys = AST_FK[st.tab] || AST_FK.semua, on = keys.filter(k => st[k]).length + (st.q ? 1 : 0);
  return '<div class="fbar astbar"><div class="sbox">' + ic('search') + '<input type="search" placeholder="Cari no. polisi, lambung, merek, lokasi…" value="' + esc(st.q || '') + '" data-fk="q"></div>' +
    keys.map(k => astOpts(st, k)).join('') +
    (on ? '<button class="btn ghost sm" data-areset>' + ic('close') + '<span>Reset filter (' + on + ')</span></button>' : '') + '</div>';
}
function astBindFilter(el, st, redraw) {
  const b = $('[data-areset]', el);
  if (b) b.onclick = () => { Object.keys(AST_FL).forEach(k => st[k] = ''); st.q = ''; redraw(); };
}

/* ---------- urutan ---------- */
const AST_SK = {
  no: r => [AST_JENIS.indexOf(r.jenis), +r.no || 0], kat: r => r.kat || '', merk: r => astNama(r).toLowerCase(), nopol: r => r.nopol || r.lamb || '~', lamb: r => r.lamb || '~',
  tahun: r => +r.tahun || 0, lokasi: r => r.lokasi || '~', kondisi: r => AST_KOND.indexOf(r.kondisi), bpkb: r => r.bpkb || '~', aksi: r => astAksi(r),
  pajak: r => r.pajakTgl || '9999', stnk: r => r.stnkTgl || '9999', due: r => [r.pajakTgl, r.stnkTgl].filter(Boolean).sort()[0] || '9999', penawaran: r => r.penawaran || '~'
};
function astSort(rows, st) {
  const k = st.sort || (st.tab === 'surat' ? 'due' : 'no'), f = AST_SK[k] || AST_SK.no, dir = st.dir === -1 ? -1 : 1;
  const cmp = (a, b) => Array.isArray(a) ? (a[0] - b[0]) || (a[1] - b[1]) : typeof a === 'number' ? a - b : String(a).localeCompare(String(b), 'id', { numeric: true });
  return rows.slice().sort((a, b) => dir * cmp(f(a), f(b)) || cmp(AST_SK.no(a), AST_SK.no(b)));
}
const astTh = (st, k, t) => { const on = (st.sort || (st.tab === 'surat' ? 'due' : 'no')) === k; return '<button type="button" class="asts' + (on ? ' on' : '') + '" data-asort="' + k + '">' + esc(t) + (on ? (st.dir === -1 ? ' ↓' : ' ↑') : '') + '</button>'; };

/* ---------- tampilan ---------- */
const astDueCell = t => { const s = astDue(t); return t ? esc(tgl(t)) + '<small>' + chip(s.t, s.tone) + '</small>' : '<span class="muted">-</span>'; };
function astCols(st) {
  const T = st.tab, kend = T === 'kend' || T === 'surat', alat = T === 'alat';
  const c = [{ th: astTh(st, 'no', 'No'), w: '44px', f: r => r._i }];
  if (T === 'semua' || T === 'jual') c.push({ th: astTh(st, 'kat', 'Jenis / Kategori'), raw: true, f: r => esc(r.kat) + '<small>' + esc(r.jenis) + '</small>' });
  else c.push({ th: astTh(st, 'kat', 'Kategori'), f: r => r.kat });
  c.push({ th: astTh(st, 'merk', alat ? 'Merek / Tipe' : 'Merek / Jenis'), raw: true, cls: 'wrap', f: r => '<b>' + esc(astNama(r) || '-') + '</b>' + (r.ket ? '<small>' + esc(r.ket) + '</small>' : '') });
  if (!alat) c.push({ th: astTh(st, 'nopol', 'No. Polisi'), raw: true, f: r => r.nopol ? '<b class="astpl">' + esc(r.nopol) + '</b>' + (r.lamb ? '<small>Lambung ' + esc(r.lamb) + '</small>' : '') : r.lamb ? esc(r.lamb) : '<span class="muted">-</span>' });
  c.push({ th: astTh(st, 'tahun', 'Tahun'), raw: true, f: r => r.tahun ? esc(r.tahun) + '<small>' + astUmur(r) + ' th</small>' : '<span class="muted">-</span>' });
  if (T !== 'surat') c.push({ th: astTh(st, 'lokasi', 'Lokasi'), f: r => r.lokasi || '-' });
  c.push({ th: astTh(st, 'kondisi', 'Kondisi'), raw: true, f: r => r.kondisi ? chip(r.kondisi, astKTone(r.kondisi)) : '-' });
  if (!alat) c.push({ th: astTh(st, 'bpkb', 'BPKB'), f: r => r.bpkb || '-' });
  if (kend || T === 'semua') {
    c.push({ th: astTh(st, 'pajak', 'Akhir Pajak'), raw: true, f: r => r.jenis === 'Kendaraan' ? astDueCell(r.pajakTgl) + (r.pajakKet && T === 'surat' ? '<small class="muted">Sheet: ' + esc(r.pajakKet) + '</small>' : '') : '<span class="muted">-</span>' });
    c.push({ th: astTh(st, 'stnk', 'Akhir STNK'), raw: true, f: r => r.jenis === 'Kendaraan' ? astDueCell(r.stnkTgl) + (r.stnkKet && T === 'surat' ? '<small class="muted">Sheet: ' + esc(r.stnkKet) + '</small>' : '') : '<span class="muted">-</span>' });
  }
  if (T === 'surat') c.push({ t: 'KIR', f: r => r.kir || '-' });
  if (T === 'jual') c.push({ th: astTh(st, 'penawaran', 'Penawaran'), cls: 'wrap', f: r => r.penawaran || '-' });
  if (T !== 'surat') c.push({ th: astTh(st, 'aksi', 'Status'), raw: true, f: r => chip(astAksi(r), astATone(astAksi(r))) });
  return c;
}
function astKpis(rows, all) {
  const own = rows.filter(r => r.aksi !== 'Terjual'), kd = own.filter(r => r.jenis === 'Kendaraan'), ab = own.filter(r => r.jenis === 'Alat Berat');
  const baik = own.filter(astBaik).length, rusak = own.filter(astRusak).length, cek = own.filter(r => r.kondisi === 'Belum Dicek').length;
  const usul = rows.filter(r => r.aksi === 'Usulan dijual').length, laku = rows.filter(r => r.aksi === 'Terjual').length;
  const lewat = kd.filter(r => astDue(r.pajakTgl).k === 'lewat' || astDue(r.stnkTgl).k === 'lewat').length, segera = kd.filter(r => astDue(r.pajakTgl).k === 'segera' || astDue(r.stnkTgl).k === 'segera').length;
  const av = own.length - kd.length - ab.length;
  return '<div class="kpis astk">' +
    kpi('Jumlah aset', num(own.length) + ' unit', num(kd.length) + ' kendaraan · ' + num(ab.length) + ' alat berat' + (av ? ' · ' + num(av) + ' aval' : '') + (rows.length !== all.length ? ' · sesuai filter' : '')) +
    kpi('Kondisi baik', num(baik), own.length ? pct(baik / own.length) + ' jalan / hidup' : '-', 'ok') +
    kpi('Rusak', num(rusak), cek ? num(cek) + ' belum dicek' : 'rusak sedang & berat', rusak ? 'bad' : '') +
    kpi('Usulan dijual', num(usul), laku ? num(laku) + ' sudah terjual' : 'belum ada yang terjual', usul ? 'warn' : '') +
    kpi('Pajak / STNK lewat', num(lewat), segera ? num(segera) + ' jatuh tempo ≤ 30 hari' : 'kendaraan', lewat ? 'bad' : '') + '</div>';
}
function astRekap(rows, st) {
  const g = groupBy(rows, r => r.jenis || 'Lainnya');
  const cnt = (a, f) => a.filter(f).length;
  const line = (a, label, cls) => {
    const own = a.filter(r => r.aksi !== 'Terjual'), u = cnt(a, r => r.aksi === 'Usulan dijual');
    return '<tr class="' + (cls || 'click') + '"' + (cls ? '' : ' data-akat="' + esc(a[0].kat) + '" data-ajen="' + esc(a[0].jenis) + '" title="Lihat daftar ' + esc(label) + '"') + '><td>' + label + '</td><td class="n"><b>' + num(own.length) + '</b></td>' +
      '<td class="n">' + num(cnt(own, astBaik)) + '</td><td class="n">' + num(cnt(own, r => r.kondisi === 'Rusak Sedang')) + '</td><td class="n">' + num(cnt(own, r => r.kondisi === 'Rusak Berat')) + '</td>' +
      '<td class="n">' + num(cnt(own, r => r.kondisi === 'Belum Dicek' || r.kondisi === 'Scrap')) + '</td><td class="n">' + num(u) + '</td><td class="n">' + (own.length ? pct(u / own.length) : '-') + '</td>' +
      '<td class="n"><b>' + num(own.length - u) + '</b></td><td class="n">' + num(cnt(a, r => r.aksi === 'Terjual')) + '</td></tr>';
  };
  const body = AST_JENIS.filter(j => g[j]).concat(Object.keys(g).filter(j => !AST_JENIS.includes(j))).map(j => {
    const k = groupBy(g[j], r => r.kat || '-');
    return '<tr class="sub"><td colspan="10"><b>' + esc(j) + '</b></td></tr>' + Object.keys(k).sort((a, b) => a.localeCompare(b, 'id')).map(x => line(k[x], esc(x))).join('') + line(g[j], 'Subtotal ' + esc(j), 'sub');
  }).join('') + line(rows, 'Total', 'grand');
  const t1 = '<section class="card"><div class="chead"><h3>Rekap per kategori</h3><div class="cmeta">klik baris untuk melihat daftar unitnya</div></div><div class="tbl"><table><thead><tr><th>Kategori</th><th class="n">Jumlah</th><th class="n">Jalan / Hidup</th><th class="n">Rusak Sedang</th><th class="n">Rusak Berat</th><th class="n">Belum dicek / Scrap</th><th class="n">Usulan dijual</th><th class="n">% Usulan</th><th class="n">Sisa aset</th><th class="n">Terjual</th></tr></thead><tbody>' + body + '</tbody></table></div></section>';
  const piv = (title, key, sub) => {
    const own = rows.filter(r => r.aksi !== 'Terjual' && (key !== 'bpkb' || r.jenis === 'Kendaraan')), m = groupBy(own, r => r[key] || 'Belum diisi');
    const ks = Object.keys(m).sort((a, b) => m[b].length - m[a].length || a.localeCompare(b, 'id'));
    return '<section class="card"><div class="chead"><h3>' + esc(title) + '</h3><div class="cmeta">' + esc(sub) + '</div></div>' + (ks.length ? '<div class="tbl"><table><thead><tr><th>' + esc(title.replace(/^Per /, '')) + '</th><th class="n">Kendaraan</th><th class="n">Alat berat</th><th class="n">Lainnya</th><th class="n">Total</th><th class="n">Rusak</th></tr></thead><tbody>' +
      ks.map(x => { const a = m[x]; return '<tr class="click" data-apiv="' + key + '" data-av="' + esc(x === 'Belum diisi' ? '' : x) + '"><td>' + esc(x) + '</td><td class="n">' + num(cnt(a, r => r.jenis === 'Kendaraan')) + '</td><td class="n">' + num(cnt(a, r => r.jenis === 'Alat Berat')) + '</td><td class="n">' + num(cnt(a, r => r.jenis !== 'Kendaraan' && r.jenis !== 'Alat Berat')) + '</td><td class="n"><b>' + num(a.length) + '</b></td><td class="n">' + num(cnt(a, astRusak)) + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<div class="empty"><p>Tidak ada data.</p></div>') + '</section>';
  };
  return t1 + '<div class="astgrid">' + piv('Per lokasi', 'lokasi', 'lokasi unit (kendaraan umumnya belum diisi di sheet)') + piv('Per lokasi BPKB', 'bpkb', 'kendaraan') + '</div>';
}
function astBody(st) {
  const all = astAll(), base = astBase(st.tab);
  if (!all.length) return AST.err ? '<div class="note">' + esc(AST.err) + '</div>' : '<div class="empty">' + ic('aset') + '<p>' + (AST.busy || !AST.at ? 'Memuat data aset…' : 'Belum ada data aset.') + '</p></div>';
  const rows = astSort(astRows(st), st); rows.forEach((r, i) => r._i = i + 1);
  const m = astMeta();
  const info = '<div class="note astinfo">' + ic('file') + '<span>Sumber: sheet <b>' + esc(m.sumber || 'Data Umum Kendaraan & Alat Berat') + '</b>' + (m.label ? ' · ' + esc(m.label) : '') + '. Satu daftar untuk semua basecamp. Menambah / mengubah data wajib kata sandi edit.</span></div>';
  const head = astKpis(rows, base) + (AST.err ? '<div class="note">' + esc(AST.err) + '</div>' : '') + editBadge() + info;
  if (st.tab === 'rekap') return head + (rows.length ? astRekap(rows, st) : '<div class="empty">' + ic('aset') + '<p>Tidak ada aset yang sesuai filter.</p></div>');
  const ttl = { semua: 'Daftar aset', kend: 'Daftar kendaraan', alat: 'Daftar alat berat', surat: 'Masa berlaku pajak & STNK kendaraan', jual: 'Usulan dijual & terjual' }[st.tab];
  return head + '<section class="card flush astcard"><div class="chead"><h3>' + esc(ttl) + '</h3><div class="cmeta">' + num(rows.length) + ' dari ' + num(base.length) + ' unit · klik judul kolom untuk mengurutkan, klik baris untuk detail</div></div>' +
    table(astCols(st), rows, { click: true, empty: 'Tidak ada aset yang sesuai filter.', emptyIcon: 'aset' }) + '</section>';
}
function astBind(el, st, fill) {
  bindRelock(el);
  $$('[data-asort]', el).forEach(b => b.onclick = e => {
    e.stopPropagation(); const k = b.dataset.asort, cur = st.sort || (st.tab === 'surat' ? 'due' : 'no');
    if (cur === k) st.dir = st.dir === -1 ? 1 : -1; else { st.sort = k; st.dir = k === 'tahun' ? -1 : 1; }
    fill();
  });
  $$('tr[data-row]', el).forEach(tr => tr.onclick = () => { const d = AST.docs.get(tr.dataset.row); if (d) astDetail(Object.assign({}, d.data, { id: d.id, _by: d.by, _at: d.at })); });
  const go = (patch) => { Object.keys(AST_FL).forEach(k => st[k] = ''); st.q = ''; Object.assign(st, patch); const t = $('[data-tab="semua"]', AST.root); if (t && st.tab !== 'semua') t.click(); else { AST.ctl.drawFilter(); fill(true); } };
  $$('tr[data-akat]', el).forEach(tr => tr.onclick = () => go({ jenis: tr.dataset.ajen, kat: tr.dataset.akat }));
  $$('tr[data-apiv]', el).forEach(tr => tr.onclick = () => { if (tr.dataset.av) go({ [tr.dataset.apiv]: tr.dataset.av }); });
}

/* ---------- detail & ubah ---------- */
function astDetail(r) {
  const p = astDue(r.pajakTgl), s = astDue(r.stnkTgl), kend = r.jenis === 'Kendaraan';
  detail({
    title: astNama(r) || r.kat, sub: [r.jenis, r.kat, r.nopol, r.lamb && 'Lambung ' + r.lamb].filter(Boolean).join(' · '),
    html: infoGrid([
      ['Jenis', r.jenis], ['Kategori', r.kat], ['Merek / jenis', r.merk || '-'], r.tipe && ['Tipe', r.tipe],
      kend && ['No. polisi', r.nopol || '-'], ['No. lambung', r.lamb || '-'], ['Tahun', r.tahun ? r.tahun + ' (' + astUmur(r) + ' tahun)' : '-'], ['Jumlah', num(r.jml || 1) + ' unit'],
      ['Lokasi', r.lokasi || '-'], ['Kondisi', r.kondisi ? chip(r.kondisi, astKTone(r.kondisi)) : '-', true], ['Status', chip(astAksi(r), astATone(astAksi(r))), true],
      kend && ['Lokasi BPKB', r.bpkb || '-'],
      kend && ['Masa akhir pajak', r.pajakTgl ? esc(tgl(r.pajakTgl, true)) + ' ' + chip(p.t, p.tone) : '-', true], kend && r.pajakKet && ['Keterangan pajak (sheet)', r.pajakKet],
      kend && ['Masa akhir STNK', r.stnkTgl ? esc(tgl(r.stnkTgl, true)) + ' ' + chip(s.t, s.tone) : '-', true], kend && r.stnkKet && ['Keterangan STNK (sheet)', r.stnkKet],
      kend && ['KIR', r.kir || '-'], r.bbm && ['BBM', r.bbm], r.penawaran && ['Penawaran', r.penawaran], r.ket && ['Keterangan', r.ket],
      ['Sumber', r.sumber ? 'Sheet, tab ' + r.sumber : 'Diisi di aplikasi'], ['Terakhir diubah', (r._by || '-') + (r._at ? ', ' + tglJam(r._at) : '')]
    ]),
    buttons: [{ id: 'ed', t: 'Ubah', icon: 'edit', pri: true, fn: m => { m.close(); astEdit(r); } }]
  });
}
const astUid = () => { const a = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', x = crypto.getRandomValues(new Uint8Array(10)); return AST_PRE + 'N' + [...x].map(v => a[v % 36]).join(''); };
async function astEdit(r) {
  if (!await editGate('Asset Alat dan Kendaraan')) return;
  const all = astAll(), uniq = k => [...new Set(all.map(x => x[k]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'id'));
  const isNew = !r, v = r ? Object.assign({}, r) : { jenis: 'Kendaraan', jml: 1, kondisi: 'Jalan', aksi: '' };
  const K = x => x.jenis === 'Kendaraan';
  openForm({
    title: isNew ? 'Tambah Aset' : 'Ubah Aset', sub: isNew ? 'Aset baru tampil untuk semua basecamp' : [r.kat, r.nopol || r.lamb, astNama(r)].filter(Boolean).join(' · '), wide: true, value: v, saveLabel: 'Simpan',
    fields: [
      { k: 'jenis', label: 'Jenis aset', type: 'seg', opts: AST_JENIS },
      { k: 'kat', label: 'Kategori', type: 'list', req: true, opts: () => uniq('kat'), ph: "mis. DUMPTRUCK 8', EXCAVATOR" },
      { k: 'merk', label: 'Merek / jenis', type: 'list', opts: () => uniq('merk'), ph: 'mis. Hino Dutro, Komatsu' },
      { k: 'tipe', label: 'Tipe', show: x => !K(x), max: 80 },
      { k: 'nopol', label: 'No. polisi', show: K, max: 20, ph: 'AA 1234 BC' },
      { k: 'lamb', label: 'No. lambung', max: 20, ph: 'mis. HD-02' },
      { k: 'tahun', label: 'Tahun', type: 'num' },
      { k: 'jml', label: 'Jumlah unit', type: 'num' },
      { k: 'lokasi', label: 'Lokasi', type: 'list', opts: () => [...new Set(uniq('lokasi').concat(bcList()))].sort() },
      { k: 'kondisi', label: 'Kondisi', type: 'list', opts: () => [...new Set(AST_KOND.concat(uniq('kondisi')))] },
      { k: 'bpkb', label: 'Lokasi BPKB', type: 'list', show: K, opts: () => uniq('bpkb') },
      { k: 'pajakTgl', label: 'Masa akhir pajak', type: 'date', show: K },
      { k: 'stnkTgl', label: 'Masa akhir STNK', type: 'date', show: K },
      { k: 'kir', label: 'KIR', show: K, max: 60 },
      { k: 'aksi', label: 'Status aset', type: 'select', empty: 'Dipakai', opts: ['Usulan dijual', 'Terjual'] },
      { k: 'penawaran', label: 'Penawaran', show: x => !!x.aksi, max: 120 },
      { k: 'ket', label: 'Keterangan', type: 'textarea', rows: 2 }
    ],
    onDelete: isNew ? null : () => astSave([{ id: r.id, data: astClean(r), del: true }]),
    onSave: async x => {
      if (K(x) && x.nopol) { const p = String(x.nopol).toUpperCase().replace(/\s+/g, ' ').trim(); x.nopol = p; if (all.some(o => o.id !== (r && r.id) && o.nopol === p)) { toast('No. polisi ' + p + ' sudah ada di daftar', 'err'); return false; } }
      const d = astClean(Object.assign({}, r || {}, x, { aset: 1 }));
      if (!K(d)) { ['nopol', 'bpkb', 'pajakTgl', 'stnkTgl', 'kir'].forEach(k => d[k] = ''); }
      if (isNew) d.no = Math.max(0, ...all.filter(o => o.jenis === d.jenis).map(o => +o.no || 0)) + 1;
      const ok = await astSave([{ id: r ? r.id : astUid(), data: d }]);
      if (ok) toast(isNew ? 'Aset ditambahkan' : 'Data aset disimpan');
      return ok;
    }
  });
}
function astClean(o) { const d = {}; Object.keys(o).forEach(k => { if (k[0] !== '_' && k !== 'id') d[k] = o[k] ?? ''; }); return d; }

/* ---------- unduh CSV & PDF ---------- */
function astCsv(st) {
  const rows = astSort(astRows(st), st);
  const H = [['No', r => r._i], ['Jenis', 'jenis'], ['Kategori', 'kat'], ['Merek / Jenis', 'merk'], ['Tipe', 'tipe'], ['No. Polisi', 'nopol'], ['No. Lambung', 'lamb'], ['Tahun', 'tahun'], ['Jumlah', 'jml'], ['Lokasi', 'lokasi'], ['Kondisi', 'kondisi'],
    ['BPKB', 'bpkb'], ['Masa Akhir Pajak', 'pajakTgl'], ['Status Pajak', r => r.jenis === 'Kendaraan' ? astDue(r.pajakTgl).t : ''], ['Masa Akhir STNK', 'stnkTgl'], ['Status STNK', r => r.jenis === 'Kendaraan' ? astDue(r.stnkTgl).t : ''], ['KIR', 'kir'],
    ['Status Aset', r => astAksi(r)], ['Penawaran', 'penawaran'], ['Keterangan', 'ket']];
  rows.forEach((r, i) => r._i = i + 1);
  const cell = v => { v = String(v ?? ''); return /[";\n,]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const txt = '﻿' + [H.map(h => h[0]).join(';')].concat(rows.map(r => H.map(h => cell(typeof h[1] === 'function' ? h[1](r) : r[h[1]])).join(';'))).join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/csv;charset=utf-8' }));
  a.download = 'Aset_Alat_Kendaraan_' + today() + '.csv'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4e3);
  toast(num(rows.length) + ' baris diunduh (CSV, buka di Excel)');
}
async function astReport(st) {
  const rows = astSort(astRows(st), st), own = rows.filter(r => r.aksi !== 'Terjual'), m = astMeta();
  const keys = AST_FK[st.tab] || [], fl = keys.filter(k => st[k]).map(k => AST_FL[k].replace(/^Semua /, '') + ': ' + ((k === 'pajak' || k === 'stnk') ? (AST_DUEF.find(x => x[0] === st[k]) || [0, st[k]])[1] : st[k])).concat(st.q ? ['Cari: ' + st.q] : []);
  const R = await pdfReport({ title: 'Daftar Asset Alat dan Kendaraan', sub: (AST_TABS.find(t => t.k === st.tab) || {}).t + ' · ' + (m.label || '') + ' · dicetak ' + tgl(today(), true) + (fl.length ? ' · Filter ' + fl.join(', ') : ''), orient: 'l', fname: 'Aset_Alat_Kendaraan' });
  const c = f => own.filter(f).length;
  R.kv([['Jumlah aset', num(own.length) + ' unit'], ['Kendaraan', num(c(r => r.jenis === 'Kendaraan'))], ['Alat berat', num(c(r => r.jenis === 'Alat Berat'))], ['Kondisi baik', num(c(astBaik))], ['Rusak', num(c(astRusak))], ['Usulan dijual', num(c(r => r.aksi === 'Usulan dijual'))]]);
  const g = groupBy(rows, r => r.kat || '-');
  R.h2('Rekap per kategori', num(Object.keys(g).length) + ' kategori');
  R.table(['Jenis', 'Kategori', 'Jumlah', 'Jalan / Hidup', 'Rusak Sedang', 'Rusak Berat', 'Usulan dijual', 'Terjual'],
    Object.keys(g).sort((a, b) => AST_JENIS.indexOf(g[a][0].jenis) - AST_JENIS.indexOf(g[b][0].jenis) || a.localeCompare(b, 'id')).map(k => { const a = g[k], o = a.filter(r => r.aksi !== 'Terjual'); return [a[0].jenis, k, num(o.length), num(o.filter(astBaik).length), num(o.filter(r => r.kondisi === 'Rusak Sedang').length), num(o.filter(r => r.kondisi === 'Rusak Berat').length), num(a.filter(r => r.aksi === 'Usulan dijual').length), num(a.filter(r => r.aksi === 'Terjual').length)]; }),
    { cs: { 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right' }, 6: { halign: 'right' }, 7: { halign: 'right' } } });
  AST_JENIS.forEach(j => {
    const a = rows.filter(r => r.jenis === j); if (!a.length) return;
    R.h2('Daftar ' + j.toLowerCase(), num(a.length) + ' unit');
    if (j === 'Kendaraan') R.table(['No', 'Kategori', 'Merek / Jenis', 'No. Polisi', 'Lambung', 'Tahun', 'Kondisi', 'BPKB', 'Akhir Pajak', 'Akhir STNK', 'Status'],
      a.map((r, i) => [i + 1, r.kat, r.merk || '-', r.nopol || '-', r.lamb || '-', r.tahun || '-', r.kondisi || '-', r.bpkb || '-', r.pajakTgl ? tgl(r.pajakTgl) + ' (' + astDue(r.pajakTgl).t + ')' : '-', r.stnkTgl ? tgl(r.stnkTgl) + ' (' + astDue(r.stnkTgl).t + ')' : '-', astAksi(r)]), { cs: { 0: { halign: 'center', cellWidth: 9 } } });
    else R.table(['No', 'Kategori', 'Merek / Tipe', 'Tahun', 'Lokasi', 'Kondisi', 'Status', 'Keterangan'],
      a.map((r, i) => [i + 1, r.kat, astNama(r) || '-', r.tahun || '-', r.lokasi || '-', r.kondisi || '-', astAksi(r), [r.penawaran, r.ket].filter(Boolean).join(' · ') || '-']), { cs: { 0: { halign: 'center', cellWidth: 9 } } });
  });
  R.sign([['Dibuat oleh,', S.user ? S.user.name : ''], ['Diperiksa oleh,', ''], ['Disetujui oleh,', '']]);
  await R.save();
}

MODS.aset = {
  title: 'Asset Alat dan Kendaraan', icon: 'aset', desc: 'Daftar kendaraan, alat berat, dan aval PT. Armada Hada Graha: kondisi, lokasi, BPKB, pajak & STNK, usulan dijual — semua bisa difilter',
  render(root) {
    const st = stateOf('aset', AST_DEF);
    if (!AST_FK[st.tab]) st.tab = 'semua';
    AST.root = root;
    const ctl = page(root, {
      key: 'aset', st, tabs: AST_TABS, report: astReport,
      actions: [{ id: 'add', t: 'Tambah Aset', icon: 'plus', pri: true }, { id: 'csv', t: 'Unduh Excel (CSV)', icon: 'dl' }, { id: 'rf', t: 'Muat ulang', icon: 'refresh' }],
      on: { add: () => astEdit(null), csv: () => astCsv(st), rf: () => { astSync(true); toast('Memuat ulang data aset…'); } },
      filter: astFilter, bindFilter: astBindFilter, body: astBody, bind: astBind
    });
    AST.ctl = APP.ctl = ctl;
    astSync();
    return ctl;
  },
  summary() {
    if (!AST.at && !AST.busy && S.token) astSync();
    const a = astAll().filter(r => r.aksi !== 'Terjual');
    if (!a.length) return { main: AST.at ? 'Belum ada data' : 'Memuat…', sub: 'Kendaraan & alat berat' };
    const k = a.filter(r => r.jenis === 'Kendaraan').length, b = a.filter(r => r.jenis === 'Alat Berat').length, ru = a.filter(astRusak).length;
    return { main: num(a.length) + ' unit aset', sub: num(k) + ' kendaraan · ' + num(b) + ' alat berat · ' + num(ru) + ' rusak' };
  }
};
