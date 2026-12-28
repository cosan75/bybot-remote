const $ = id => document.getElementById(id), enc = new TextEncoder();
const S = { port: null, writer: null, busySince: 0, move: null, horn: false, lamp: false, blocked: false, speed: CONFIG.startSpeed, stops: 0, hornOff: 0, beat: 0, timer: 0, lock: null, closing: false };

const PC = !/Android|iPhone|iPad/.test(navigator.userAgent);

// ---------- 화면 ----------
function draw() {
  const on = !!S.writer;
  $('start').hidden = on; $('drive').hidden = !on;
  $('wl').setAttribute('class', 'wheel ' + (S.move ? S.move.left : ''));
  $('wr').setAttribute('class', 'wheel ' + (S.move ? S.move.right : ''));
  const warn = S.blocked && (!S.move || 'FGI'.includes(S.move.code));
  $('say').className = warn ? 'warn' : '';
  const text = warn ? CONFIG.blocked : S.move ? S.move.name : PC ? CONFIG.idlePC : CONFIG.idle;
  if ($('say').textContent !== text) $('say').textContent = text;
  if (!S.move) $('knob').style.transform = '';
  $('lamp').setAttribute('aria-pressed', S.lamp); $('lamp').textContent = S.lamp ? '전등 끄기' : '전등 켜기';
  $('horn').classList.toggle('on', S.horn);
  [...$('speeds').children].forEach((b, i) => b.setAttribute('aria-checked', i === S.speed));
}
CONFIG.speeds.forEach((s, i) => {
  const b = document.createElement('button'); b.textContent = s.name; b.setAttribute('role', 'radio');
  b.onclick = () => { S.speed = i; S.beat = 0; draw(); tick(); }; $('speeds').append(b);
});

// ---------- 보내기: 누르는 동안 되풀이하고, 떼면 멈춤을 여러 번 보낸다 ----------
async function tick() {
  if (!S.writer) return;
  if (S.busySince) { if (Date.now() - S.busySince > 2000) lost(); return; }   // 밀린 명령을 쌓지 않는다
  let out = '';
  if (S.beat++ % 8 === 0) out += CONFIG.speeds[S.speed].code + (S.lamp ? 'W' : 'w');
  if (S.horn) out += 'V'; else if (S.hornOff > 0) { S.hornOff--; out += 'v'; }
  if (S.move) out += S.move.code; else if (S.stops > 0) { S.stops--; out += 'S'; }
  if (!out) return;
  S.busySince = Date.now();
  try { await S.writer.write(enc.encode(out)); S.busySince = 0; } catch { S.busySince = 0; lost(); }
}
function setMove(m) { if (m === S.move) return; S.move = m; if (!m) S.stops = 5; draw(); tick(); }
function setHorn(v) { if (v === S.horn) return; S.horn = v; if (!v) S.hornOff = 4; draw(); tick(); }
function release() { held.clear(); $('pad').classList.remove('on'); setMove(null); setHorn(false); }

// ---------- 연결 ----------
async function listen(port) {
  try {
    const r = port.readable.getReader(); S.reader = r;
    for (;;) {
      const { value, done } = await r.read(); if (done) break;
      for (const c of value) {
        const was = S.blocked;
        if (c === 88) S.blocked = true; else if (c === 120) S.blocked = false;   // 'X' 막힘, 'x' 풀림
        if (S.blocked && !was) navigator.vibrate?.(120);
        if (S.blocked !== was) draw();
      }
    }
  } catch {}
  if (S.port === port && !S.closing) lost();
}
// HC-06은 첫 시도에 실패하는 일이 있어 세 번까지 다시 연다
const wait = ms => new Promise(r => setTimeout(r, ms));
async function open(port) {
  for (let n = 1; ; n++) {
    $('connect').textContent = n > 1 ? `연결하는 중… (${n}번째)` : '연결하는 중…';
    try {
      await Promise.race([port.open({ baudRate: 9600 }), wait(15000).then(() => { throw new DOMException('no answer in 15s', 'TimeoutError'); })]);
      return;
    } catch (e) {
      if (n >= 3 || e.name === 'TimeoutError') throw e;
      if (e.name === 'InvalidStateError') try { await port.close(); } catch {}
      await wait(900);
    }
  }
}
// 블루투스 직렬 포트만 달라고 해야 크롬이 '주변 기기' 권한을 직접 묻는다. 조건이 없으면 권한이 없을 때 빈 목록만 나온다
const SPP = '00001101-0000-1000-8000-00805f9b34fb';
const ASK = { allowedBluetoothServiceClassIds: [SPP], filters: [{ bluetoothServiceClassId: SPP }] };
async function connect(pick) {
  $('msg').textContent = ''; $('connect').disabled = true; $('connect').textContent = '연결하는 중…';
  let known = false;
  try {
    let port = pick ? null : (await navigator.serial.getPorts())[0];
    known = !!port;
    if (!port) port = await navigator.serial.requestPort(ASK);
    await open(port);
    Object.assign(S, { port, writer: port.writable.getWriter(), busySince: 0, move: null, horn: false, lamp: false, blocked: false, stops: 3, hornOff: 1, beat: 0, closing: false });
    S.timer = setInterval(tick, 120); $('other').hidden = true; draw(); listen(port); tick();
    navigator.wakeLock?.request('screen').then(l => S.lock = l).catch(() => {});
  } catch (e) {
    if (e.name === 'NotFoundError') $('msg').textContent = PC ? '바이봇을 고르지 않았어요. 목록에서 HC-06을 누르고 연결을 눌러 주세요.' : '바이봇을 고르지 않았어요. 목록이 비어 있으면 휴대폰 설정 → 애플리케이션 → Chrome → 권한에서 주변 기기를 허용하고, 크롬을 완전히 닫았다가 다시 열어 주세요.';
    else { $('msg').textContent = `연결하지 못했어요. ${PC ? '컴퓨터' : '휴대폰'} 블루투스 설정의 등록된 기기에 HC-06이 있는지 보고, 바이봇 전원을 껐다 켠 뒤 다시 눌러 주세요. (원인: ${e.name} ${e.message})`; $('other').hidden = !known; }
  } finally { $('connect').disabled = false; $('connect').textContent = '바이봇 연결하기'; }
}
async function close() {
  const { port, writer, reader } = S; S.closing = true; clearInterval(S.timer);
  Object.assign(S, { writer: null, port: null, reader: null, move: null, horn: false, blocked: false }); draw();
  S.lock?.release().catch(() => {}); S.lock = null;
  try { await reader?.cancel(); reader?.releaseLock(); } catch {}
  try { writer?.releaseLock(); } catch {}
  try { await port?.close(); } catch {}
}
function lost() { if (!S.writer) return; close(); $('msg').textContent = '연결이 끊겼어요. 바이봇은 저절로 멈춰요. 가까이 가서 다시 연결해 주세요.'; }
$('connect').onclick = () => connect(false);
$('other').onclick = () => connect(true);
$('bye').onclick = async () => {
  release(); const w = S.writer; clearInterval(S.timer);
  try { await Promise.race([w.write(enc.encode('vSwS')), new Promise(r => setTimeout(r, 600))]); } catch {}
  close();
};

// ---------- 손가락과 키보드 ----------
const pad = $('pad'); let finger = null;
function aim(e) {
  const b = pad.getBoundingClientRect(), r = b.width / 2;
  let x = (e.clientX - b.left - r) / r, y = (e.clientY - b.top - r) / r; const d = Math.hypot(x, y);
  if (d > .72) { x *= .72 / d; y *= .72 / d; }
  let m = null;
  if (d >= .24) m = CONFIG.moves[(Math.round(Math.atan2(x, -y) / (Math.PI / 4)) + 8) % 8];
  setMove(m); $('knob').style.transform = `translate(${x * r}px,${y * r}px)`;
}
pad.addEventListener('pointerdown', e => { if (finger !== null) return; finger = e.pointerId; pad.setPointerCapture(finger); pad.classList.add('on'); aim(e); });
pad.addEventListener('pointermove', e => { if (e.pointerId === finger) aim(e); });
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(t, e => { if (e.pointerId !== finger) return; finger = null; pad.classList.remove('on'); setMove(null); draw(); });
$('horn').addEventListener('pointerdown', e => { $('horn').setPointerCapture(e.pointerId); setHorn(true); });
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) $('horn').addEventListener(t, () => setHorn(false));
$('lamp').onclick = () => { S.lamp = !S.lamp; S.beat = 0; draw(); tick(); };
const held = new Set(), KEYS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
function keyMove() {
  let x = 0, y = 0; for (const k of held) { x += KEYS[k][0]; y += KEYS[k][1]; }
  setMove(x || y ? CONFIG.moves[(Math.round(Math.atan2(x, -y) / (Math.PI / 4)) + 8) % 8] : null);
}
addEventListener('keydown', e => { if (S.writer && KEYS[e.key]) { e.preventDefault(); held.add(e.key); keyMove(); } });
addEventListener('keyup', e => { if (held.delete(e.key)) keyMove(); });
addEventListener('blur', release);
document.addEventListener('visibilitychange', () => { if (document.hidden) release(); });
document.addEventListener('contextmenu', e => e.preventDefault());

// 안드로이드의 다른 브라우저(삼성 인터넷, 카카오톡, 네이버 등)에서는 크롬으로 넘긴다
const UA = navigator.userAgent;
if (PC) $('guide').textContent = '바이봇의 전원을 켜고 아래 버튼을 누른 뒤, 목록에서 HC-06을 골라 주세요.';
if (/Android/.test(UA) && /SamsungBrowser|KAKAOTALK|NAVER|; wv\)|Firefox|EdgA|OPR\/|Whale/i.test(UA)) {
  $('connect').hidden = true; $('chrome').hidden = false;
  $('guide').textContent = '지금 브라우저에서는 바이봇을 고를 수 없어요. 아래 버튼을 눌러 크롬으로 열어 주세요.';
} else if (!('serial' in navigator)) {
  $('connect').hidden = true;
  $('guide').textContent = '이 브라우저에서는 바이봇에 연결할 수 없어요. 안드로이드 휴대폰에서 최신 크롬으로 열어 주세요. 아이폰은 바이봇의 블루투스와 연결되지 않아요.';
}
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
draw();
