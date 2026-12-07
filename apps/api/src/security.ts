import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto'
import argon2 from 'argon2'
import { HttpError } from './database.js'

function secret(name: string) {
  const value = process.env[name]
  if (!value || !/^[0-9a-f]{64}$/i.test(value)) throw new HttpError(503, 'security_configuration_required')
  return Buffer.from(value, 'hex')
}

const mac = (key: string, value: string) =>
  createHmac('sha256', secret(key)).update(value).digest('hex')

export const cnicLookup = (cnic: string) => mac('CNIC_LOOKUP_KEY', cnic)
export const sessionHash = (token: string) => mac('SESSION_SECRET', 'session:' + token)
export const ipLookup = (ip: string) => mac('SESSION_SECRET', 'ip:' + ip)

export function protectCnic(cnic: string) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', secret('DATA_ENCRYPTION_KEY'), iv)
  const encrypted = Buffer.concat([cipher.update(cnic, 'utf8'), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64')
}

export function revealCnic(value: string) {
  const bytes = Buffer.from(value, 'base64')
  const decoder = createDecipheriv('aes-256-gcm', secret('DATA_ENCRYPTION_KEY'), bytes.subarray(0,12))
  decoder.setAuthTag(bytes.subarray(12,28))
  return Buffer.concat([decoder.update(bytes.subarray(28)),decoder.final()]).toString('utf8')
}

export const hashPassword = (value: string) => argon2.hash(value, {
  type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1,
})
export const verifyPassword = argon2.verify

