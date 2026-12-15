// Arranque para el Node.js de Plesk (y PM2): un solo servidor Next.
// Plesk inyecta PORT; si no está (PM2 local), usa 3013 solo en localhost.
const { createServer } = require("http");
const next = require("next");

const port = parseInt(process.env.PORT || "3013", 10);
const hostname = process.env.HOSTNAME || "127.0.0.1";
const app = next({ dev: false, hostname, port });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  createServer((req, res) => handle(req, res)).listen(port, hostname, () => {
    console.log(`bazar en http://${hostname}:${port}`);
  });
});
