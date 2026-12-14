import crypto from 'crypto';

export function generateGalleryToken(): { token: string; tokenHash: string } {
  const token = crypto.randomBytes(24).toString('base64url');
  const pepper = process.env.TOKEN_PEPPER || '';
  const tokenHash = crypto.createHash('sha256').update(`${pepper}:${token}`).digest('hex');
  return { token, tokenHash };
}

export function hashGalleryToken(token: string): string {
  const pepper = process.env.TOKEN_PEPPER || '';
  return crypto.createHash('sha256').update(`${pepper}:${token}`).digest('hex');
}
