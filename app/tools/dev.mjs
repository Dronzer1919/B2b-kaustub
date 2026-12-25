// `npm start`: the mock API and the dev server together.
import { spawn } from 'node:child_process';
import { connect } from 'node:net';

const run = (...args) => spawn(process.execPath, args, { stdio: 'inherit' });
const listening = (port) =>
  new Promise((done) => {
    const socket = connect(port, 'localhost')
      .on('connect', () => done(!socket.destroy()))
      .on('error', () => done(false));
  });

// proxy.conf.json expects the API on 4300. A mock that already runs there is reused.
const mock = (await listening(4300)) ? null : run('tools/mock/server.mjs', '--demo');
const app = run('node_modules/@angular/cli/bin/ng.js', 'serve', ...process.argv.slice(2));

app.on('exit', (code) => {
  mock?.kill();
  process.exit(code ?? 0);
});
