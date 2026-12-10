module.exports = {
  apps: [
    {
      name: 'sarvam-2027-cluster',
      script: './server/index.js',
      instances: 'max',
      exec_mode: 'cluster',
      max_memory_restart: '350M',
      env: {
        NODE_ENV: 'production',
        PORT: 3001,
        CLUSTER_MODE: 'true',
      },
    },
  ],
};
