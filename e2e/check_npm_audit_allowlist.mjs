import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(__dirname, '..')
const DEFAULT_SECURITY_MD = path.join(REPO_ROOT, 'docs', 'SECURITY.md')

const SEVERITY_RANK = {
  info: 0,
  low: 1,
  moderate: 2,
  high: 3,
  critical: 4,
}

/**
 * Parse the "## Accepted Risk Allow-List" Markdown table in docs/SECURITY.md.
 * Expected columns: package | severity | reason | mitigation | review date
 */
export function parseAllowlistFromSecurityMd(markdownText) {
  const lines = markdownText.split(/\r?\n/)
  let inSection = false
  const allowlist = new Map()

  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (/^##+\s+Accepted Risk Allow-List/i.test(line)) {
      inSection = true
      continue
    }
    if (inSection && /^##+\s+/.test(line)) {
      break
    }
    if (!inSection || !line.startsWith('|')) {
      continue
    }

    const cells = line
      .split('|')
      .slice(1, -1)
      .map((cell) => cell.trim())
    if (cells.length < 5) continue

    const pkgRaw = cells[0].replace(/`/g, '').trim()
    const sevRaw = cells[1].replace(/`/g, '').trim().toLowerCase()
    const reason = cells[2]
    const mitigation = cells[3]
    const reviewDate = cells[4].replace(/`/g, '').trim()

    // Skip table header and separator rows or explicit placeholder rows
    if (
      !pkgRaw ||
      pkgRaw.toLowerCase() === 'package' ||
      /^-+$/.test(pkgRaw) ||
      pkgRaw.toLowerCase() === '(none)' ||
      pkgRaw.toLowerCase() === 'none'
    ) {
      continue
    }

    allowlist.set(pkgRaw, {
      package: pkgRaw,
      severity: sevRaw,
      reason,
      mitigation,
      reviewDate,
    })
  }

  return allowlist
}

function loadAuditReport(auditJsonPath) {
  if (auditJsonPath) {
    const raw = fs.readFileSync(path.resolve(auditJsonPath), 'utf8').replace(/^\uFEFF/, '')
    return JSON.parse(raw)
  }

  let rawStdout = ''
  try {
    rawStdout = execSync('npm audit --omit=dev --json', {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      maxBuffer: 20 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
  } catch (err) {
    rawStdout = String(err?.stdout || '')
    if (!rawStdout.trim()) {
      throw new Error(`npm audit failed with empty stdout: ${err?.stderr || err?.message}`)
    }
  }
  const stdout = rawStdout.replace(/^\uFEFF/, '').trim()
  return JSON.parse(stdout)
}

function main() {
  const args = process.argv.slice(2)
  let auditJsonPath = null
  let securityMdPath = DEFAULT_SECURITY_MD

  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--audit-json' && args[i + 1]) {
      auditJsonPath = args[i + 1]
      i += 1
    } else if (args[i] === '--security-md' && args[i + 1]) {
      securityMdPath = path.resolve(args[i + 1])
      i += 1
    }
  }

  if (!fs.existsSync(securityMdPath)) {
    process.stderr.write(`FAIL: Missing security policy file at ${securityMdPath}\n`)
    process.exit(1)
  }

  const allowlist = parseAllowlistFromSecurityMd(fs.readFileSync(securityMdPath, 'utf8'))
  const report = loadAuditReport(auditJsonPath)
  const vulnerabilities = report.vulnerabilities || {}
  const counts = report.metadata?.vulnerabilities || {}

  const unapproved = []
  const approvedActive = []
  const todayIso = new Date().toISOString().slice(0, 10)

  for (const [pkgName, vuln] of Object.entries(vulnerabilities)) {
    const sev = String(vuln.severity || '').toLowerCase()
    if ((SEVERITY_RANK[sev] ?? 0) < SEVERITY_RANK.high) {
      continue
    }

    const entry = allowlist.get(pkgName)
    if (!entry) {
      unapproved.push(`${pkgName} (${sev}) — NOT in docs/SECURITY.md Accepted Risk Allow-List`)
      continue
    }

    const allowedRank = SEVERITY_RANK[entry.severity] ?? -1
    if (allowedRank < (SEVERITY_RANK[sev] ?? 0)) {
      unapproved.push(
        `${pkgName} (${sev}) — exceeds allow-listed severity "${entry.severity}" in docs/SECURITY.md`
      )
      continue
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.reviewDate) || entry.reviewDate < todayIso) {
      unapproved.push(
        `${pkgName} (${sev}) — allow-list review date "${entry.reviewDate}" is invalid or expired (today: ${todayIso})`
      )
      continue
    }

    approvedActive.push(`${pkgName} (${sev}, review by ${entry.reviewDate})`)
  }

  process.stdout.write(
    `[npm-audit-gate] Production vulnerability summary: ${JSON.stringify(counts)}\n`
  )
  if (approvedActive.length > 0) {
    process.stdout.write(
      `[npm-audit-gate] Active allow-listed high/critical advisories: ${approvedActive.join(', ')}\n`
    )
  }

  if (unapproved.length > 0) {
    process.stderr.write(
      `FAIL: ${unapproved.length} unapproved high/critical npm advisory(ies) detected:\n` +
        unapproved.map((item) => `  - ${item}`).join('\n') +
        '\n'
    )
    process.exit(1)
  }

  process.stdout.write(
    'PASS: Zero unapproved high/critical advisories in production dependencies (npm audit --omit=dev).\n'
  )
}

main()
