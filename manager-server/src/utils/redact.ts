/** 凭证脱敏规则——所有读取日志/文件内容的路径共用，避免各模块各写一份 */
const REDACT_RULES: Array<[RegExp, string]> = [
  [/7656119\d{10}:[^\s]+/g, 'SteamID:[REDACTED]'],
  [/GSLT\s+\S+/gi, 'GSLT [REDACTED]'],
  [/Login_Token\s+\S+/gi, 'Login_Token [REDACTED]'],
  [/Password\s+\S+/gi, 'Password [REDACTED]'],
  [/login\s+\S+/gi, 'login [REDACTED]'],
];

/** 把文本里的凭证（令牌/密码/登录凭据）替换为占位符 */
export function redactSecrets(text: string): string {
  let result = text;
  for (const [pattern, replacement] of REDACT_RULES) {
    result = result.replace(pattern, replacement);
  }
  return result;
}
