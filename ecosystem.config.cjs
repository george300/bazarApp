// PM2 (producción en el VPS): un solo proceso Next en el puerto 3013.
// Nginx/Plesk hace de proxy inverso hacia este puerto; el 5433 de PostgreSQL
// queda solo para localhost (no se expone).
// Nota: en el server de producción el 3003 ya lo usa otra app, por eso 3013.
module.exports = {
  apps: [
    {
      name: "bazar",
      script: "./node_modules/.bin/next",
      args: "start -H 127.0.0.1 -p 3013",
      cwd: ".",
      instances: 1,
      autorestart: true,
      max_memory_restart: "900M",
      env: {
        NODE_ENV: "production",
      },
    },
  ],
};
