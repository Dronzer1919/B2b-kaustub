// `npm start`: the backend in ../api and the dev server together.
import { execSync, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { connect } from 'node:net';

const run = (args, cwd) => spawn(process.execPath, args, { cwd, stdio: 'inherit' });
const listening = (port) =>
  new Promise((done) => {
    const socket = connect(port, 'localhost')
      .on('connect', () => done(!socket.destroy()))
      .on('error', () => done(false));
  });

/** proxy.conf.json expects the API on 4300. One that already runs there is reused. */
function startApi() {
  if (!existsSync('../api/node_modules'))
    throw new Error('Run `npm ci` in ../api first, or use `npm run mock` with `npx ng serve`.');
  // Builds, then fills the database if it is still empty.
  execSync('npm run seed', { cwd: '../api', stdio: 'inherit' });
  return run(['dist/main.js'], '../api');
}

const api = (await listening(4300)) ? null : startApi();
const app = run(['node_modules/@angular/cli/bin/ng.js', 'serve', ...process.argv.slice(2)]);

app.on('exit', (code) => {
  api?.kill();
  process.exit(code ?? 0);
});
