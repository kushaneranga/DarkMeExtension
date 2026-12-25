import { createServer } from 'node:http';

export async function fixture() {
  const server = createServer((_, res) => {
    res.setHeader('Content-Type', 'text/html');
    res.end(`<!doctype html><style>body {background:white;color:black}</style>
      <p>Reading</p><video muted></video><button>Play</button>`);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return { server, url: 'http://127.0.0.1:' + server.address().port + '/' };
}
