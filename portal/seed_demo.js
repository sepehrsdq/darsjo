'use strict';

/**
 * Demo seed for the file panel (Railway demo only).
 *
 * Recreates the demo accounts with the same passwords as the LMS demo,
 * fills a few teacher folders with tiny generated sample files and adds
 * sample recorded sessions. It is destructive on purpose: every deploy of
 * the demo starts from the same small scene. It refuses to run unless
 * DEMO_MODE is on.
 */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const { pool, query, initDb } = require('./lib/db');
const sec = require('./lib/security');

const DEMO = ['1', 'true', 'yes'].includes(String(process.env.DEMO_MODE || '').toLowerCase());
if (!DEMO) {
  console.log('[seed_demo] skipped: DEMO_MODE is off');
  process.exit(0);
}

const ROOT = path.resolve(process.env.FILES_ROOT || '/data/files');
const LMS_URL = (process.env.LMS_URL || 'https://darsjo.qqsp.ir').replace(/\/+$/, '');

/* ------------------------------------------------------------------ */
/*  tiny sample files (no external dependencies)                      */
/* ------------------------------------------------------------------ */

function demoPdf(lines) {
  const esc = (text) => String(text).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const ops = ['BT', '/F1 20 Tf', '60 780 Td', `(${esc(lines[0])}) Tj`, '/F1 12 Tf', '0 -34 Td'];
  for (const line of lines.slice(1)) {
    ops.push(`(${esc(line)}) Tj`);
    ops.push('0 -20 Td');
  }
  ops.push('ET');
  const stream = Buffer.from(ops.join('\n'), 'latin1');
  const objects = [
    Buffer.from('<< /Type /Catalog /Pages 2 0 R >>'),
    Buffer.from('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'),
    Buffer.from(
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R ' +
        '/Resources << /Font << /F1 5 0 R >> >> >>'
    ),
    Buffer.concat([
      Buffer.from(`<< /Length ${stream.length} >>\nstream\n`),
      stream,
      Buffer.from('\nendstream'),
    ]),
    Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'),
  ];
  const parts = [Buffer.from('%PDF-1.4\n')];
  let length = parts[0].length;
  const offsets = [];
  objects.forEach((body, index) => {
    offsets.push(length);
    const head = Buffer.from(`${index + 1} 0 obj\n`);
    const tail = Buffer.from('\nendobj\n');
    parts.push(head, body, tail);
    length += head.length + body.length + tail.length;
  });
  const xrefPos = length;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) xref += `${String(offset).padStart(10, '0')} 00000 n \n`;
  xref += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  parts.push(Buffer.from(xref));
  return Buffer.concat(parts);
}

let CRC_TABLE = null;
function crcTable() {
  if (CRC_TABLE) return CRC_TABLE;
  CRC_TABLE = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    CRC_TABLE[n] = c;
  }
  return CRC_TABLE;
}
function crc32(buf) {
  const table = crcTable();
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) c = table[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}
function demoPng() {
  const w = 320;
  const h = 200;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  const set = (x, y, r, g, b) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const i = y * (w * 4 + 1) + 1 + x * 4;
    raw[i] = r;
    raw[i + 1] = g;
    raw[i + 2] = b;
    raw[i + 3] = 255;
  };
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      let r = 240;
      let g = 253;
      let b = 250;
      if (y < 26) { r = 13; g = 148; b = 136; }
      if (x > 22 && x < 298 && y > 44 && y < 176) { r = 255; g = 255; b = 255; }
      if (y > 60 && y < 68 && x > 38 && x < 200) { r = 15; g = 118; b = 110; }
      const inCircle = (cx, cy, rad) => (x - cx) ** 2 + (y - cy) ** 2 <= rad * rad;
      if (inCircle(92, 118, 30)) { r = 20; g = 184; b = 166; }
      if (inCircle(164, 118, 30)) { r = 251; g = 191; b = 36; }
      if (inCircle(236, 118, 30)) { r = 219; g = 39; b = 119; }
      if (y > 154 && y < 158 && x > 38 && x < 280) { r = 180; g = 205; b = 200; }
      set(x, y, r, g, b);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

/* ------------------------------------------------------------------ */
/*  seed                                                               */
/* ------------------------------------------------------------------ */

const PALETTE = ['#1E3A5F', '#2563EB', '#0F766E', '#7C3AED', '#B45309', '#BE123C', '#0369A1', '#4D7C0F'];
function colorFor(name) {
  let h = 0;
  for (const ch of String(name)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

const USERS = [
  { username: 'admin', display: 'مدیر سامانه', role: 'admin', pass: 'Admin@1405pass', quota: 0 },
  { username: 'teacher1', display: 'خانم رضایی', role: 'teacher', pass: 'Teacher@1405', quota: 15 * 1024 ** 3 },
  { username: 'teacher2', display: 'آقای محمدی', role: 'teacher', pass: 'Teacher@1405', quota: 15 * 1024 ** 3 },
  { username: 'teacher3', display: 'خانم کریمی', role: 'teacher', pass: 'Teacher@1405', quota: 15 * 1024 ** 3 },
  { username: 'teacher4', display: 'آقای نوری', role: 'teacher', pass: 'Teacher@1405', quota: 15 * 1024 ** 3 },
];

function writeFile(rel, data) {
  const target = path.join(ROOT, ...rel.split('/'));
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, data);
}

function sampleSet() {
  return {
    pdf: demoPdf([
      'Darsjo demo worksheet',
      'Sample lesson file for the public demo.',
      '',
      '1)  2 + 3 = ....',
      '2)  12 / 4 = ....',
      '3)  7 x 6 = ....',
    ]),
    png: demoPng(),
    txt: Buffer.from(
      'یادداشت‌های کلاس نمونه\nاین فایل برای نمایش سامانهٔ فایل در نسخهٔ نمایشی ساخته شده است.\n',
      'utf8'
    ),
  };
}

function seedFiles() {
  let count = 0;
  for (const user of USERS) {
    const home = path.join(ROOT, user.username);
    fs.rmSync(home, { recursive: true, force: true });
    fs.mkdirSync(home, { recursive: true });
  }

  const samples = sampleSet();
  const t1 = 'teacher1';
  writeFile(`${t1}/جزوهٔ درس.pdf`, samples.pdf);
  writeFile(`${t1}/کاربرگ تمرین.png`, samples.png);
  writeFile(`${t1}/یادداشت کلاس.txt`, samples.txt);
  count += 3;

  writeFile(`${t1}/سوم الف-ریاضی/جزوهٔ درس.pdf`, samples.pdf);
  writeFile(`${t1}/سوم الف-ریاضی/کاربرگ تمرین.png`, samples.png);
  writeFile(`${t1}/سوم الف-ریاضی/یادداشت کلاس.txt`, samples.txt);
  count += 3;

  writeFile(
    `${t1}/سوم الف-علوم/خلاصهٔ فصل.pdf`,
    demoPdf(['Darsjo demo - Science summary', 'Living things need food, water and air.', '', 'Sample file for the demo.'])
  );
  writeFile(`${t1}/سوم الف-علوم/آزمایش جانوران.png`, samples.png);
  count += 2;

  writeFile(`${t1}/سوم الف-فارسی/کاربرگ نشانه‌ها.pdf`, samples.pdf);
  writeFile(`${t1}/سوم الف-فارسی/متن املا.txt`, samples.txt);
  count += 2;

  for (const user of USERS.filter((item) => item.role === 'teacher' && item.username !== 'teacher1')) {
    writeFile(`${user.username}/یادداشت کلاس.txt`, samples.txt);
    count += 1;
  }
  return count;
}

function daysAgo(days) {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

async function seedDatabase() {
  await initDb();
  await query(
    'TRUNCATE TABLE audit_log, sessions, captchas, settings, backup_runs, lms_sessions, users RESTART IDENTITY CASCADE'
  );

  for (const user of USERS) {
    await query(
      `INSERT INTO users (username, display_name, role, password_hash, quota_bytes, avatar_color, must_change_password)
       VALUES ($1, $2, $3, $4, $5, $6, FALSE)`,
      [user.username, user.display, user.role, sec.hashPassword(user.pass), user.quota, colorFor(user.username)]
    );
  }

  const sessions = [
    [900001, 'teacher1', 'خانم رضایی', 'ریاضی', 'سوم الف', 1, 'معرفی و شروع درس', 9, '۱۸:۰۰'],
    [900002, 'teacher1', 'خانم رضایی', 'ریاضی', 'سوم الف', 2, 'تمرین و مرور', 4, '۲۲:۰۰'],
    [900003, 'teacher2', 'آقای محمدی', 'علوم', 'سوم ب', 1, 'معرفی و شروع درس', 8, '۱۶:۰۰'],
    [900004, 'teacher3', 'خانم کریمی', 'فارسی', 'چهارم الف', 1, 'معرفی و شروع درس', 7, '۲۰:۰۰'],
    [900005, 'teacher4', 'آقای نوری', 'اجتماعی', 'چهارم ب', 1, 'معرفی و شروع درس', 6, '۱۵:۰۰'],
  ];
  for (const [id, teacher, name, subject, cls, number, title, ago, duration] of sessions) {
    const when = daysAgo(ago);
    await query(
      `INSERT INTO lms_sessions
         (lms_session_id, teacher_username, teacher_name, offering_title, class_name,
          session_number, session_title, session_date, status, recording_name,
          playback_url, download_url, duration_label, recorded_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'ended',$9,$10,'',$11,$8)`,
      [
        id,
        teacher,
        name,
        subject,
        cls,
        number,
        title,
        when,
        `${subject} — ${cls} — جلسه ${number}`,
        `${LMS_URL}/demo/classroom?mode=replay&session=${number}`,
        duration,
      ]
    );
  }
}

async function main() {
  const fileCount = seedFiles();
  await seedDatabase();
  console.log(`[seed_demo] ok: ${USERS.length} accounts, ${fileCount} sample files in ${ROOT}`);
  console.log('[seed_demo] admin / Admin@1405pass  •  teacher1 / Teacher@1405');
}

main()
  .catch((err) => {
    console.error('[seed_demo] failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      await pool.end();
    } catch {
      /* ignore */
    }
  });
