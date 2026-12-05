import { createInterface } from 'node:readline/promises'
import { stdin, stdout } from 'node:process'
import { cnic, password } from '../../../packages/shared/accounts.js'
import { database, transaction } from './database.js'
import { cnicLookup, hashPassword, protectCnic } from './security.js'

const terminal = createInterface({ input: stdin, output: stdout })
try {
  const name = (await terminal.question('Administrator name: ')).trim()
  const number = cnic.parse(await terminal.question('Administrator CNIC: '))
  // Read the password from the process environment so it stays out of arguments.
  const pin = password.parse(process.env.KK_ADMIN_PASSWORD)
  if (name.length < 2 || name.length > 160) throw new Error('Invalid name')
  const hashed = await hashPassword(pin)
  await transaction(async client => {
    const { rows: [user] } = await client.query(
      "insert into kissan.users(role,status,name) values('admin','active',$1) returning id", [name])
    await client.query(
      'insert into kissan.user_credentials values($1,$2,$3,$4)',
      [user.id, cnicLookup(number), protectCnic(number), hashed])
    await client.query(
      "insert into kissan.audit_logs(subject_id,action) values($1,'administrator_provisioned')", [user.id])
  })
  console.log('Administrator provisioned.')
} catch {
  console.error('Provisioning failed. Check the database connection, identity fields and password policy.')
  process.exitCode = 1
} finally {
  terminal.close()
  if (process.env.DATABASE_URL) await database().end()
}

