import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'

const baseUrl = process.env.UNDAKIT_UI_URL || 'http://localhost:5173'
const chrome = process.env.CHROME_BIN || 'google-chrome'

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

function fetchStatus(path) {
  return execFileSync('curl', ['-sS', '-o', '/dev/null', '-w', '%{http_code}', `${baseUrl}${path}`], { encoding: 'utf8' }).trim()
}

assert(fetchStatus('/') === '200', 'root page is not available')
assert(fetchStatus('/workspace/auth/login') === '200', 'workspace login route is not available')
assert(fetchStatus('/s/cake.demo.local/workspace/auth/login') === '200', 'tenant login route is not available')
assert(existsSync('dist/404.html'), 'static 404.html has not been built')

const dom = execFileSync(chrome, [
  '--headless=new', '--disable-gpu', '--no-sandbox', '--dump-dom',
  `${baseUrl}/workspace/auth/login`,
], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
assert(dom.includes('Undakit'), 'browser could not render the login page')

console.log(`Undakit UI smoke checks passed at ${baseUrl}`)
