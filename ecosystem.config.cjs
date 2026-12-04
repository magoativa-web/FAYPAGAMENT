// PM2 usa CommonJS para carregar o arquivo de configuração.
// Como o projeto é ESM ("type": "module"), a extensão .cjs evita o erro ERR_REQUIRE_ESM.
module.exports = {
  apps: [
    {
      name: 'faypagament-whatsapp',
      script: 'server/index.mjs',
      cwd: __dirname,
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_memory_restart: '512M',
      time: true,
      env: {
        NODE_ENV: 'production',
      },
    },
  ],
}
