// 一条命令推上 GitHub：node publish.cjs <github用户名> [仓库名]
// 先决条件：GitHub 上已经有同名空仓库（新建时不要勾 README / .gitignore / LICENSE）。
const { execSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const user = process.argv[2];
const repo = process.argv[3] || 'dsh-mikasa-pet';
if (!user) {
  console.error('用法: node publish.cjs <github用户名> [仓库名]');
  process.exit(1);
}
if (!fs.existsSync(path.join(__dirname, '.git'))) {
  console.error('当前目录不是 git 仓库');
  process.exit(1);
}

const url = `https://github.com/${user}/${repo}.git`;
const cwd = __dirname;
const git = (args) => spawnSync('git', args, { cwd, encoding: 'utf8' });

// 先看仓库在不在：不存在就直说怎么建，别甩一坨 git 报错
// 注意别加 --exit-code：空仓库没有任何 ref，`--exit-code` 会返回 2，把「刚建好的空仓库」误判成不存在
const probe = git(['ls-remote', url]);
if (probe.status !== 0) {
  console.error(`\n远端还不存在或没有权限：${url}`);
  console.error(`先去建一个空仓库（不要勾 README / .gitignore / LICENSE）：`);
  console.error(`  https://github.com/new?name=${repo}&owner=${user}\n`);
  console.error('建好后再跑一次本命令即可，本地提交和远端地址都已经就位。');
  process.exit(2);
}

const remotes = git(['remote']).stdout.split('\n').filter(Boolean);
if (remotes.includes('origin')) git(['remote', 'remove', 'origin']);
git(['remote', 'add', 'origin', url]);

console.log(`\n推送到 ${url}`);
console.log('第一次会弹出 GitHub 登录（浏览器授权），登录完就自动继续。\n');
const push = spawnSync('git', ['push', '-u', 'origin', 'HEAD:main'], { cwd, stdio: 'inherit' });
if (push.status !== 0) {
  console.error('\n推送失败。若是认证问题：git config --global credential.helper manager 已就绪，');
  console.error('重跑本命令会重新弹登录窗口；也可以先在浏览器登录 GitHub 后再试。');
  process.exit(1);
}
console.log(`\n完成。仓库地址: https://github.com/${user}/${repo}`);
