/** O campo IP aceita texto livre (ex.: nome do Wi-Fi); Ping e VNC precisam de um endereço. */
export function ehEnderecoIp(valor?: string | null): boolean {
  const texto = (valor || '').trim();
  const ipv4 = /^((25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(25[0-5]|2[0-4]\d|1?\d?\d)$/;
  return ipv4.test(texto) || (texto.includes(':') && /^[0-9a-f:.]+$/i.test(texto));
}

/** Endereços contidos no campo, que pode ter mais de um ("10.0.0.1, 10.0.0.2"). */
export function extrairIps(texto?: string | null): string[] {
  return (texto || '').split(/[,;/\s]+/).filter(ehEnderecoIp);
}
