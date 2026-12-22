import { execFileSync } from 'node:child_process'

/** Tests run against the real build. SKIP_BUILD=1 reuses the last one. */
export default function build() {
  if (!process.env.SKIP_BUILD) execFileSync('npm', ['run', 'build'], { stdio: 'pipe' })
}
