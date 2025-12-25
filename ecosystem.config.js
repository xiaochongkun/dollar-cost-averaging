module.exports = {
  apps: [
    {
      name: 'dca-calculator',
      script: 'node',
      args: '.next/standalone/server.js',
      cwd: '/home/kunkka/projects/dollar-cost-averaging',
      env: {
        NODE_ENV: 'production',
        PORT: '3110',
        HOSTNAME: '100.103.163.38',
      },
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_restarts: 10,
      min_uptime: '10s',
      max_memory_restart: '500M',
      error_file: '~/.pm2/logs/dca-calculator-error.log',
      out_file: '~/.pm2/logs/dca-calculator-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
    },
  ],
};
