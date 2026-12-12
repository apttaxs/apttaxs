#!/usr/bin/env node
/**
 * RealTax 원클릭 실행기 — 패키지 설치 → DB 준비 → 백엔드·프론트 동시 실행 → 브라우저 열기.
 *
 *   node scripts/dev.mjs          (또는 루트에서 npm start / start.bat / ./start.sh)
 *
 * 환경변수
 *   NO_OPEN=1          브라우저를 자동으로 열지 않음
 *   SKIP_BACKEND=1     백엔드 없이 프론트만 실행 (프론트는 기본이 목업 API라 그대로 동작)
 *   PYTHON=<경로>       사용할 파이썬 지정
 *   BACKEND_PORT=8000  FRONTEND_PORT=5173
 *
 * 설치는 필요할 때만 합니다: requirements.txt / package-lock.json 내용과 OS가 바뀌었을 때.
 * Windows와 WSL이 같은 폴더를 쓰므로 venv는 OS별로 나누고(.venv / .venv-win),
 * node_modules는 다른 OS에서 설치된 것이면 지우고 다시 설치합니다.
 */
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BACKEND = path.join(ROOT, 'backend');
const FRONTEND = path.join(ROOT, 'frontend');
const IS_WIN = process.platform === 'win32';
const IS_WSL = process.platform === 'linux' && /microsoft/i.test(safeRead('/proc/version'));
// 윈도우 파이썬은 기본 인코딩이 CP949라 한글 주석이 있는 alembic.ini 등을 못 읽으므로 UTF-8 모드로 실행
process.env.PYTHONUTF8 = '1';
const BACKEND_PORT = Number(process.env.BACKEND_PORT ?? 8000);
const FRONTEND_PORT = Number(process.env.FRONTEND_PORT ?? 5173);

const c = (code) => (s) => (process.stdout.isTTY ? `\x1b[${code}m${s}\x1b[0m` : s);
const bold = c('1'), dim = c('2'), red = c('31'), green = c('32'), yellow = c('33'), blue = c('34'), magenta = c('35');
const log = (msg) => console.log(`${bold(magenta('[realtax]'))} ${msg}`);
const warn = (msg) => console.log(`${bold(yellow('[realtax]'))} ${yellow(msg)}`);

function safeRead(p) {
  try {
    return readFileSync(p, 'utf8');
  } catch {
    return '';
  }
}
const hashOf = (...files) => createHash('sha1').update(files.map(safeRead).join('\0')).digest('hex');

/** 동기 실행. 실패하면 예외. Windows의 npm(.cmd)은 shell이 필요합니다. */
function run(cmd, args, cwd, { shell = false } = {}) {
  log(dim(`$ ${[path.basename(cmd), ...args].join(' ')}  (${path.relative(ROOT, cwd) || '.'})`));
  const r = shell
    ? spawnSync([cmd, ...args].join(' '), { cwd, stdio: 'inherit', shell }) // 고정 인자만 쓰므로 안전 (DEP0190 회피)
    : spawnSync(cmd, args, { cwd, stdio: 'inherit' });
  if (r.status !== 0) throw new Error(`${path.basename(cmd)} ${args.join(' ')} 실패 (exit ${r.status ?? r.error?.message})`);
}
const tryRun = (...a) => {
  try {
    run(...a);
    return true;
  } catch {
    return false;
  }
};

/** OneDrive 동기화·백신이 파일을 잠깐 잡고 있으면 EPERM/EBUSY가 나므로 재시도 후 rmdir로 한 번 더 */
function removeDir(dir) {
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  } catch (e) {
    if (IS_WIN) spawnSync('cmd', ['/c', 'rmdir', '/s', '/q', `"${dir}"`], { stdio: 'ignore', windowsVerbatimArguments: true });
    else spawnSync('rm', ['-rf', dir], { stdio: 'ignore' });
    if (existsSync(dir)) {
      throw new Error(`${path.relative(ROOT, dir)} 폴더를 지우지 못했습니다(${e.code}). 실행 중인 dev 서버/에디터를 닫고 폴더를 직접 지운 뒤 다시 실행하세요.`);
    }
  }
}

// ───────────────────────── 0. Node 버전 ─────────────────────────
if (Number(process.versions.node.split('.')[0]) < 18) {
  console.error(red(`Node.js 18 이상이 필요합니다 (현재 ${process.version}). https://nodejs.org 에서 LTS를 설치하세요.`));
  process.exit(1);
}

// ───────────────────────── 1. 프론트엔드 패키지 ─────────────────────────
function setupFrontend() {
  const nm = path.join(FRONTEND, 'node_modules');
  const stampFile = path.join(nm, '.realtax-stamp');
  const platform = `${process.platform}-${process.arch}`;
  const want = `${platform}-${hashOf(path.join(FRONTEND, 'package.json'), path.join(FRONTEND, 'package-lock.json'))}`;
  // 설치/삭제가 중간에 끊기면 이 표시가 남고, 다음 실행에서 깨끗하게 다시 설치합니다.
  const incomplete = path.join(FRONTEND, '.realtax-install-incomplete');
  const have = safeRead(stampFile).trim();
  if (have === want && !existsSync(incomplete)) return log(`프론트 패키지 ${green('최신')}`);

  // 다른 OS에서 설치된 node_modules는 네이티브 바이너리(esbuild 등)가 맞지 않으므로 지우고 다시 설치
  const foreign = have ? !have.startsWith(`${platform}-`) : !existsSync(path.join(nm, '@esbuild', platform));
  if (existsSync(nm) && (foreign || existsSync(incomplete))) {
    writeFileSync(incomplete, '');
    log(foreign ? '다른 OS에서 설치된 node_modules를 지우고 다시 설치합니다…' : '이전 설치가 중간에 끊겨 node_modules를 새로 설치합니다…');
    removeDir(nm);
  }
  writeFileSync(incomplete, '');
  log('프론트 패키지 설치 중… (처음 한 번은 1~2분 걸립니다)');
  run('npm', ['install', '--no-fund', '--no-audit'], FRONTEND, { shell: IS_WIN });
  writeFileSync(stampFile, want);
  rmSync(incomplete, { force: true });
}

// ───────────────────────── 2. 백엔드 venv + DB ─────────────────────────
function findPython() {
  const candidates = process.env.PYTHON
    ? [[process.env.PYTHON, []]]
    : IS_WIN
      ? [['py', ['-3.13']], ['py', ['-3.12']], ['py', ['-3.11']], ['py', ['-3']], ['python', []]]
      : [['python3.13', []], ['python3.12', []], ['python3.11', []], ['python3', []], ['python', []]];
  for (const [cmd, pre] of candidates) {
    const r = spawnSync(cmd, [...pre, '-c', 'import sys; print(sys.version_info >= (3, 10))'], { encoding: 'utf8' });
    if (r.status === 0 && r.stdout.trim() === 'True') return [cmd, pre];
  }
  return null;
}

function setupBackend() {
  const venv = path.join(BACKEND, IS_WIN ? '.venv-win' : '.venv');
  const py = path.join(venv, IS_WIN ? 'Scripts/python.exe' : 'bin/python');

  if (!existsSync(py)) {
    const found = findPython();
    if (!found) throw new Error('Python 3.10 이상을 찾지 못했습니다. https://www.python.org 에서 설치하거나 PYTHON 환경변수로 지정하세요.');
    const [cmd, pre] = found;
    log(`가상환경 생성: ${path.relative(ROOT, venv)}`);
    if (!tryRun(cmd, [...pre, '-m', 'venv', venv], BACKEND)) {
      // Debian/Ubuntu(WSL)에 python3-venv가 없으면 ensurepip가 없어 실패 → pip 없이 만들고 바깥 pip로 설치
      rmSync(venv, { recursive: true, force: true });
      run(cmd, [...pre, '-m', 'venv', '--without-pip', venv], BACKEND);
    }
  }

  const stampFile = path.join(venv, '.realtax-stamp');
  const want = hashOf(path.join(BACKEND, 'requirements.txt'));
  if (safeRead(stampFile).trim() !== want) {
    log('백엔드 패키지 설치 중…');
    const req = ['install', '-q', '--disable-pip-version-check', '-r', 'requirements.txt'];
    const hasPip = spawnSync(py, ['-m', 'pip', '--version'], { stdio: 'ignore' }).status === 0;
    if (hasPip) run(py, ['-m', 'pip', ...req], BACKEND);
    else {
      const found = findPython();
      if (!found) throw new Error('venv에 pip가 없고 시스템 pip도 찾지 못했습니다.');
      run(found[0], [...found[1], '-m', 'pip', '--python', py, ...req], BACKEND);
    }
    writeFileSync(stampFile, want);
  } else log(`백엔드 패키지 ${green('최신')}`);

  log('DB 마이그레이션·시드…');
  run(py, ['-m', 'alembic', 'upgrade', 'head'], BACKEND);
  run(py, ['-m', 'app.seed.run'], BACKEND);
  return py;
}

// ───────────────────────── 3. 서버 실행·종료 ─────────────────────────
const children = [];
let shuttingDown = false;

function start(name, color, cmd, args, cwd, { shell = false, onLine, optional = false } = {}) {
  // POSIX: 별도 프로세스 그룹으로 띄워 종료 시 그룹 전체(npm→vite, uvicorn reloader→worker)를 정리
  const opts = { cwd, shell, detached: !IS_WIN, env: { ...process.env, FORCE_COLOR: '1' } };
  const child = shell ? spawn([cmd, ...args].join(' '), opts) : spawn(cmd, args, opts);
  children.push(child);
  const tag = bold(color(`[${name}]`.padEnd(10)));
  for (const stream of [child.stdout, child.stderr]) {
    let buf = '';
    stream.setEncoding('utf8');
    stream.on('data', (chunk) => {
      buf += chunk;
      const lines = buf.split(/\r?\n/);
      buf = lines.pop();
      for (const line of lines) {
        if (line.trim()) console.log(`${tag} ${line}`);
        onLine?.(line.replace(/\x1b\[[0-9;]*m/g, ''));
      }
    });
  }
  child.on('exit', (code) => {
    if (shuttingDown) return;
    if (optional) {
      // 백엔드는 없어도 프론트(목업 API)가 동작하므로 전체를 끄지 않습니다.
      warn(`${name} 서버가 종료되었습니다 (exit ${code}). 포트 ${BACKEND_PORT}를 다른 프로그램이 쓰고 있는지 확인하세요. 프론트는 계속 실행됩니다.`);
      return;
    }
    console.log(red(`${name} 서버가 종료되었습니다 (exit ${code}). 전체를 종료합니다.`));
    shutdown(code || 1);
  });
  return child;
}

function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  log('서버를 종료합니다…');
  for (const ch of children) {
    if (ch.exitCode !== null || !ch.pid) continue;
    try {
      if (IS_WIN) spawnSync('taskkill', ['/pid', String(ch.pid), '/T', '/F'], { stdio: 'ignore' });
      else process.kill(-ch.pid, 'SIGTERM');
    } catch {
      /* 이미 종료됨 */
    }
  }
  setTimeout(() => process.exit(code), 300);
}
process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

function waitForHttp(url, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve) => {
    const tick = () => {
      const req = http.get(url, (res) => {
        res.resume();
        resolve(true);
      });
      req.on('error', () => (Date.now() > deadline ? resolve(false) : setTimeout(tick, 400)));
      req.setTimeout(2000, () => req.destroy());
    };
    tick();
  });
}

function openBrowser(url) {
  if (process.env.NO_OPEN) return;
  const [cmd, args, opts] = IS_WIN
    ? ['cmd', ['/c', 'start', '""', url], { windowsVerbatimArguments: true }]
    : IS_WSL
      ? ['cmd.exe', ['/c', 'start', url], { cwd: '/mnt/c' }] // WSL → Windows 기본 브라우저 (WSL은 "" 인자를 이스케이프해 버리므로 제목 인자 생략)
      : process.platform === 'darwin'
        ? ['open', [url], {}]
        : ['xdg-open', [url], {}];
  const ch = spawn(cmd, args, { stdio: 'ignore', detached: true, ...opts });
  ch.on('error', () => warn(`브라우저를 열지 못했습니다. 직접 여세요: ${url}`));
  ch.unref();
}

// ───────────────────────── main ─────────────────────────
async function main() {
  console.log(bold('\n  RealTax — 부동산 양도소득세 계산기\n'));

  setupFrontend();

  // npm run setup: 설치·DB 준비만 하고 종료
  if (process.argv.includes('--setup-only')) {
    if (!process.env.SKIP_BACKEND) setupBackend();
    log(green('설치 완료. 이제 npm run dev 또는 npm start 로 실행하세요.'));
    return;
  }

  let backendOk = false;
  if (!process.env.SKIP_BACKEND) {
    try {
      const py = setupBackend();
      if (await waitForHttp(`http://localhost:${BACKEND_PORT}/api/v1/health`, 0)) {
        log(`백엔드가 이미 ${BACKEND_PORT}번 포트에서 실행 중이라 그대로 사용합니다.`);
      } else {
        start('backend', blue, py, ['-m', 'uvicorn', 'app.main:app', '--reload', '--port', String(BACKEND_PORT)], BACKEND, { optional: true });
      }
      backendOk = true;
    } catch (e) {
      warn(`백엔드를 건너뜁니다: ${e.message}`);
      warn('프론트는 목업 API로 동작하므로 화면은 그대로 확인할 수 있습니다.');
    }
  }

  // 포트가 이미 쓰이고 있으면 Vite가 다른 포트를 고르므로 실제 주소는 Vite 출력에서 읽습니다.
  let gotUrl;
  const urlFromVite = new Promise((resolve) => (gotUrl = resolve));
  start('frontend', green, 'npm', ['run', 'dev', '--', '--port', String(FRONTEND_PORT)], FRONTEND, {
    shell: IS_WIN,
    onLine: (line) => {
      const m = line.match(/Local:\s+(http:\/\/\S+)/);
      if (m) gotUrl(m[1]);
    },
  });
  const timeout = (ms) => new Promise((r) => setTimeout(() => r(null), ms));
  const frontendUrl = (await Promise.race([urlFromVite, timeout(60_000)])) ?? `http://localhost:${FRONTEND_PORT}/`;

  const [feReady, beReady] = await Promise.all([
    waitForHttp(frontendUrl, 30_000),
    backendOk ? waitForHttp(`http://localhost:${BACKEND_PORT}/api/v1/health`, 60_000) : Promise.resolve(false),
  ]);
  if (shuttingDown) return;

  console.log('');
  log(`${bold('준비 완료')}  ${feReady ? green('●') : red('●')} 화면  ${bold(frontendUrl)}`);
  if (backendOk) log(`           ${beReady ? green('●') : red('●')} API   ${bold(`http://localhost:${BACKEND_PORT}/docs`)}`);
  log(dim('종료하려면 Ctrl+C'));
  console.log('');
  if (feReady) openBrowser(frontendUrl);
}

main().catch((e) => {
  console.error(red(`\n실행 실패: ${e.message}`));
  shutdown(1);
});
