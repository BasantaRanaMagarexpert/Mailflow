import argon2 from 'argon2';

// Argon2id with OWASP's minimum recommended parameters (19 MiB, 2 passes, 1 lane).
const OPTIONS = { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 };

export const hashPassword = (password) => argon2.hash(password, OPTIONS);

export async function verifyPassword(hash, password) {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

// Used when the email does not exist, so response time does not reveal valid accounts.
const timingHash = await argon2.hash('mailflow-timing-equalizer', OPTIONS);
export const burnPasswordCheck = (password) => verifyPassword(timingHash, password);
