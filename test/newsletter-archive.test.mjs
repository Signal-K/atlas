import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'

const raw = fs.readFileSync(new URL('../public/newsletter/archive-v1.json', import.meta.url), 'utf8')
const archive = JSON.parse(raw)
const keysOnly = (value, keys) => assert.ok(Object.keys(value).every(key => keys.includes(key)))

test('the public v1 archive has unique issues, sections and forecast dates', () => {
  assert.equal(archive.version, 1)
  keysOnly(archive, ['version', 'issues'])
  assert.ok(archive.issues.length >= 2)
  assert.equal(new Set(archive.issues.map(issue => issue.slug)).size, archive.issues.length)
  for (const issue of archive.issues) {
    keysOnly(issue, ['slug', 'number', 'title', 'period', 'published', 'summary', 'sections'])
    assert.match(issue.slug, /^\d{4}-\d{2}-\d{2}$/)
    assert.equal(issue.published, issue.slug)
    assert.ok(issue.published <= new Date().toISOString().slice(0, 10), 'Do not serve future issues in a static archive')
    assert.ok(Number.isInteger(issue.number) && issue.number > 0)
    assert.equal(new Set(issue.sections.map(section => section.id)).size, issue.sections.length)
    for (const section of issue.sections) {
      keysOnly(section, ['id', 'title', 'paragraphs', 'links', 'forecast'])
      assert.match(section.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      assert.ok(section.paragraphs.every(paragraph => typeof paragraph === 'string'))
      const rows = section.forecast ?? []
      assert.equal(new Set(rows.map(row => row[0])).size, rows.length)
      assert.ok(rows.every(row => row.length === 5 && row.every(cell => typeof cell === 'string')))
    }
  }
})

test('archive does not contain email templates, recipient details or tracked URLs', () => {
  assert.doesNotMatch(raw, /<[^>]+>|\{\{\{?|unsubscribe|mailing address|\bpreview\b|utm_|[\w.+-]+@[\w.-]+\.[a-z]{2,}/i)
  for (const issue of archive.issues) for (const section of issue.sections) for (const link of section.links) {
    keysOnly(link, ['label', 'url'])
    const url = new URL(link.url)
    assert.equal(url.protocol, 'https:')
    assert.equal(url.username, '')
    assert.equal(url.password, '')
  }
})

test('both readers request the same versioned editorial archive', () => {
  const web = fs.readFileSync(new URL('../src/components/NewsletterReader.tsx', import.meta.url), 'utf8')
  const native = fs.readFileSync(new URL('../ios/App/Tonight/NewsletterArchiveView.swift', import.meta.url), 'utf8')
  const xcode = fs.readFileSync(new URL('../ios/Atlas.xcodeproj/project.pbxproj', import.meta.url), 'utf8')
  assert.match(web, /'\/newsletter\/archive-v1\.json'/)
  assert.match(native, /https:\/\/youratlas\.cc\/newsletter\/archive-v1\.json/)
  assert.equal((xcode.match(/NewsletterArchiveView.swift in Sources/g) ?? []).length, 2)
})
