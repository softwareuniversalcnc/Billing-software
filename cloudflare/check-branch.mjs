if (process.env.WORKERS_CI_BRANCH !== 'cloudflare-prod') {
  throw new Error('Deployments require the cloudflare-prod branch in Workers Builds.');
}
