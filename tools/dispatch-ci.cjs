// 手动 dispatch 一次并轮询结果：用来区分「push 没触发」和「workflow 跑不起来」
const { execFileSync } = require('node:child_process');
const REPO = 'Mikasa1124/dsh-mikasa-pet';

function token() {
  const out = execFileSync('git', ['credential', 'fill'], { input: 'protocol=https\nhost=github.com\n\n', encoding: 'utf8' });
  return out.split('\n').find((l) => l.startsWith('password=')).slice('password='.length).trim();
}

async function call(path, init = {}) {
  const res = await fetch('https://api.github.com' + path, {
    method: init.method || 'GET',
    body: init.body,
    headers: {
      Authorization: 'Bearer ' + token(),
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'dsh-cmd-ci',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });
  const text = await res.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = text.slice(0, 200); }
  return { status: res.status, body };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const d = await call(`/repos/${REPO}/actions/workflows/test.yml/dispatches`, {
    method: 'POST',
    body: JSON.stringify({ ref: 'main' }),
  });
  console.log('dispatch →', d.status, JSON.stringify(d.body));

  for (let i = 1; i <= 10; i += 1) {
    await sleep(6000);
    const runs = await call(`/repos/${REPO}/actions/runs?per_page=3`);
    const list = (runs.body && runs.body.workflow_runs) || [];
    console.log(`  第 ${i} 次轮询：total=${runs.body && runs.body.total_count}`);
    if (list.length) {
      for (const r of list) {
        console.log(`    #${r.run_number} ${r.status}/${r.conclusion || '-'} event=${r.event} sha=${r.head_sha.slice(0, 7)} url=${r.html_url}`);
      }
      break;
    }
  }
})();
