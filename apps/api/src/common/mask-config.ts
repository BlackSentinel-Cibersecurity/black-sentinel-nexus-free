export function maskConfig(
  config: Record<string, any> | null,
): Record<string, any> | null {
  if (!config) return null;
  const masked: Record<string, any> = {};
  const sensitivePatterns = [
    'password',
    'secret',
    'token',
    'key',
    'apikey',
    'api_key',
    'accesskey',
    'access_key',
    'clientsecret',
    'client_secret',
    'primarykey',
    'primary_key',
    'apitoken',
    'api_token',
    'accesstoken',
    'access_token',
    'hec',
    'servicaccountkey',
  ];
  for (const [key, value] of Object.entries(config)) {
    const lowerKey = key.toLowerCase();
    if (
      sensitivePatterns.some((p) => lowerKey.includes(p)) &&
      typeof value === 'string'
    ) {
      masked[key] = '********';
    } else {
      masked[key] = value;
    }
  }
  return masked;
}

/** Fields sent back still masked keep the stored value. */
export function mergeConfig(
  stored: Record<string, any> | null,
  incoming: Record<string, any>,
): Record<string, any> {
  const merged: Record<string, any> = {};
  for (const [key, value] of Object.entries(incoming)) {
    merged[key] = value === '********' ? stored?.[key] : value;
  }
  return merged;
}
