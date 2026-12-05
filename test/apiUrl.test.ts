import test from 'node:test'
import assert from 'node:assert/strict'
import { APPLICATION_PATH, buildApplicationEndpoint } from '../src/lib/apiUrl.ts'

test('empty / undefined base: relative endpoint (development, Vite proxy)', () => {
  assert.equal(buildApplicationEndpoint(''), '/api/membership-applications')
  assert.equal(buildApplicationEndpoint(undefined), '/api/membership-applications')
  assert.equal(buildApplicationEndpoint('   '), '/api/membership-applications')
})

test('production base: full Render origin + path', () => {
  assert.equal(buildApplicationEndpoint('https://cyber-brains-api.onrender.com'), 'https://cyber-brains-api.onrender.com/api/membership-applications')
})

test('trailing slashes and surrounding whitespace are removed (no double slash)', () => {
  for (const base of ['https://cyber-brains-api.onrender.com/', 'https://cyber-brains-api.onrender.com///', '  https://cyber-brains-api.onrender.com/  ']) {
    assert.equal(buildApplicationEndpoint(base), 'https://cyber-brains-api.onrender.com/api/membership-applications')
  }
})

test('the path matches the backend route', () => {
  assert.equal(APPLICATION_PATH, '/api/membership-applications')
})
