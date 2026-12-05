import { describe, expect, it } from 'vitest'
import { cnic, identity, password, registration } from '../packages/shared/accounts.js'

describe('CNIC and password policy', () => {
  it('normalizes the two accepted CNIC formats', () => {
    expect(cnic.parse('12345-1234567-1')).toBe('1234512345671')
    expect(cnic.parse('1234512345671')).toBe('1234512345671')
    expect(cnic.safeParse('12345/1234567/1').success).toBe(false)
  })
  it('accepts longer passwords with letters, digits and symbols', () => {
    expect(password.parse('0Grain!29')).toBe('0Grain!29')
    for (const value of ['00000000', '12345678', '01234567', '1234567', '1234abcd', 5291738, 'a'.repeat(129)]) {
      expect(password.safeParse(value).success).toBe(false)
    }
  })
  it('accepts legacy and new passwords for sign-in', () => {
    for (const value of ['05291738', '0Grain!29']) {
      expect(identity.parse({ cnic: '1234512345671', password: value }).password).toBe(value)
    }
  })
})

const base = {
  cnic: '12345-1234567-1', password: '0Grain!29', confirm: '0Grain!29', name: 'Test Account',
  phone: '03000000000', province: 'Punjab', district: 'Lahore', tehsil: 'Lahore',
  local: 'Test City', address: 'Test address', language: 'ur', terms: true,
}
describe('registration validation', () => {
  it.each(['farmer', 'buyer'])('accepts a valid %s payload', role => {
    expect(registration.safeParse({ ...base, role }).success).toBe(true)
  })
  it('requires officer details and disallows public admin registration', () => {
    expect(registration.safeParse({ ...base, role: 'inspector' }).success).toBe(false)
    expect(registration.safeParse({ ...base, role: 'inspector', details: {
      qualifications: 'Agriculture', experience: 'Two years', serviceDistrict: 'Lahore', radius: 10,
    } }).success).toBe(true)
    expect(registration.safeParse({ ...base, role: 'admin' }).success).toBe(false)
  })
  it('rejects mismatched passwords and missing consent', () => {
    expect(registration.safeParse({ ...base, role: 'farmer', confirm: 'Different!9' }).success).toBe(false)
    expect(registration.safeParse({ ...base, role: 'farmer', terms: false }).success).toBe(false)
  })
})

