function line(level: string, msg: string, extra?: unknown) {
  const payload = extra !== undefined ? ` ${JSON.stringify(extra)}` : "";
  console.log(`[${new Date().toISOString()}] [${level}] ${msg}${payload}`);
}

export const log = {
  info: (msg: string, extra?: unknown) => line("INFO", msg, extra),
  warn: (msg: string, extra?: unknown) => line("WARN", msg, extra),
  error: (msg: string, extra?: unknown) => line("ERROR", msg, extra),
};
