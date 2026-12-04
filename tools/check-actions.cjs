// 用 Git Credential Manager 里的凭据查 / 修仓库的 Actions 开关（token 绝不打印）
const { execFileSync } = require('node:child_process');

const REPO = 'Mikasa1124/dsh-mikasa-pet';
const API = 'https://api.github.com';

function token() {
  const out = execFileSync('git', ['credential', 'fill'], {
    input: 'protocol=https\nhost=github.com\n\n',
    encoding: 'utf8',
  });
  const line = out.split('\n').find((l) => l.startsWith('password='));
  if (!line) throw new Error('凭据管理器里没有 github.com 的密码');
  return line.slice('password='.length).trim();
}

async function call(path, init = {}) {
  const res = await fetch(API + path, {
    ...init,
    headers: {
      Authorization: 'Bearer ' + token(),
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'dsh-command-ci-check',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers || {}),
    },
  });
  const text = await res.text();
  let body = null;
  try { body = JSON.parse(text); } catch { body = text.slice(0, 200); }
  return { status: res.status, body };
}

(async () => {
  const perm = await call(`/repos/${REPO}/actions/permissions`);
  console.log('GET actions/permissions →', perm.status, JSON.stringify(perm.body));

  if (perm.status === 200 && perm.body && perm.body.enabled === false) {
    const put = await call(`/repos/${REPO}/actions/permissions`, {
      method: 'PUT',
      body: JSON.stringify({ enabled: true, allowed_actions: 'all' }),
    });
    console.log('PUT actions/permissions {enabled:true} →', put.status, JSON.stringify(put.body));
    const again = await call(`/repos/${REPO}/actions/permissions`);
    console.log('复查 →', again.status, JSON.stringify(again.body));
  }

  const wf = await call(`/repos/${REPO}/actions/workflows`);
  console.log('workflows →', wf.status, JSON.stringify(wf.body && wf.body.workflows ? wf.body.workflows.map((w) => ({ name: w.name, state: w.state, path: w.path })) : wf.body));
})();
