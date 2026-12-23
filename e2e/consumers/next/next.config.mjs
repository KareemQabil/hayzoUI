/** @type {import('next').NextConfig} */
export default {
  // One folder that starts with plain Node: what a container image would copy.
  output: 'standalone',
  outputFileTracingRoot: import.meta.dirname,
}
