// Usage: pnpm user:create <email>   (password read from AUTOAPPLY_PASSWORD or prompted)
import { createInterface } from 'node:readline/promises';
import { hash } from '@node-rs/argon2';
import { loginSchema } from '@autoapply/shared';
import { config } from '../config';
import { createDb, runMigrations } from '../db/db';
import { users } from '../db/schema';

async function main() {
  const email = process.argv[2];
  let password = process.env.AUTOAPPLY_PASSWORD;
  if (!password) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    password = await rl.question('Password (min 12 chars): ');
    rl.close();
  }
  const parsed = loginSchema.safeParse({ email, password });
  if (!parsed.success || parsed.data.password.length < 12) {
    console.error('Need a valid email and a password of at least 12 characters.');
    process.exit(1);
  }
  const { db, pool } = createDb(config.DATABASE_URL);
  try {
    await runMigrations(db);
    await db
      .insert(users)
      .values({ email: parsed.data.email, passwordHash: await hash(parsed.data.password) })
      .onConflictDoUpdate({ target: users.email, set: { passwordHash: await hash(parsed.data.password) } });
    console.log(`User ${parsed.data.email} saved.`);
  } finally {
    await pool.end();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
