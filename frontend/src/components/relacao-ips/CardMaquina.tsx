import type { Maquina } from './types';

interface CardMaquinaProps {
  maquina: Maquina;
  ipCopiadoId: number | null;
  onCopiarIp: (ip: string, id: number) => void;
  onPing?: (nome: string, ip: string) => void;
  onEditar: (m: Maquina) => void;
  onExcluir: (m: Maquina) => void;
}

export function formatarUsuarioAd(ad?: string | null): string {
  if (!ad) return '';
  let limpo = ad.trim();
  if (limpo.includes('\\')) {
    limpo = limpo.split('\\').pop() || limpo;
  }
  if (limpo.includes('/')) {
    limpo = limpo.split('/').pop() || limpo;
  }
  return limpo.replace(/^@+/, '').trim();
}

/** O campo IP aceita texto livre; Ping e VNC só fazem sentido com um endereço de verdade. */
function ehEnderecoIp(valor?: string | null): boolean {
  const texto = (valor || '').trim();
  const ipv4 = /^((25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(25[0-5]|2[0-4]\d|1?\d?\d)$/;
  return ipv4.test(texto) || (texto.includes(':') && /^[0-9a-f:.]+$/i.test(texto));
}

function simplificarNomeOffice(office?: string | null): string {
  if (!office) return '';
  const limpo = office.trim();
  if (!limpo || /^(nao identificado|não identificado|falha na consulta|falha|sem office|-|—)$/i.test(limpo)) {
    return '';
  }
  if (/\b(365|o365|m365)\b/i.test(limpo)) {
    return 'Microsoft 365';
  }
  const matchAno = limpo.match(/\b(20\d\d)\b/);
  if (matchAno) {
    return `Office ${matchAno[1]}`;
  }
  return limpo;
}

export function CardMaquina({
  maquina: m,
  ipCopiadoId,
  onCopiarIp,
  onPing,
  onEditar,
  onExcluir,
}: CardMaquinaProps) {
  const usuarioAdLimpo = formatarUsuarioAd(m.usuario_ad);

  const ipValido = ehEnderecoIp(m.ip);
  const complemento = [simplificarNomeOffice(m.office), m.antivirus].filter(Boolean).join(' · ');

  return (
    <div className="machine-list-row">
      <div className="ml-cell ml-machine">
        <strong className="ml-primary" title={m.nome_maquina}>
          {m.nome_maquina}
        </strong>
        {ipValido ? (
          <button
            type="button"
            className="ml-ip-text"
            onClick={() => onCopiarIp(m.ip!, m.id)}
            title="Clique para copiar o IP"
          >
            <code>{m.ip}</code>
            <span className="ml-ip-copy">{ipCopiadoId === m.id ? '✓ copiado' : '⧉'}</span>
          </button>
        ) : (
          <span className="ml-secondary" title={m.ip ? `Campo IP: ${m.ip}` : undefined}>
            {m.ip ? `Sem IP válido (${m.ip})` : 'Sem IP'}
          </span>
        )}
      </div>

      <div className="ml-cell ml-user">
        <span className="ml-primary" title={m.usuario || ''}>
          {m.usuario || <span className="ml-muted">Não informado</span>}
        </span>
        <span className="ml-secondary" title={usuarioAdLimpo ? `Usuário AD: ${usuarioAdLimpo}` : undefined}>
          {usuarioAdLimpo ? `@${usuarioAdLimpo}` : '—'}
        </span>
      </div>

      <div className="ml-cell ml-setor">
        <span className="ml-primary ml-regular">{m.setor || <span className="ml-muted">—</span>}</span>
      </div>

      <div className="ml-cell ml-software">
        <span className="ml-primary ml-regular" title={m.sistema_operacional || ''}>
          {m.sistema_operacional || <span className="ml-muted">—</span>}
        </span>
        <span className="ml-secondary" title={complemento}>
          {complemento || '—'}
        </span>
      </div>

      <div className="ml-cell ml-actions">
        {ipValido && (
          <>
            <a
              href={`vnc://${m.ip}`}
              className="btn btn-sm vnc-button"
              title={`Abrir UltraVNC para conectar em ${m.ip}`}
            >
              Acessar
            </a>
            {onPing && (
              <button
                type="button"
                className="ml-ping"
                onClick={() => onPing(m.nome_maquina, m.ip!)}
                title={`Disparar teste de ping contínuo em ${m.ip}`}
              >
                Ping
              </button>
            )}
          </>
        )}
        <button
          type="button"
          className="ml-icon-button"
          onClick={() => onEditar(m)}
          title="Editar máquina"
          aria-label={`Editar ${m.nome_maquina}`}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 20h9" />
            <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
          </svg>
        </button>
        <button
          type="button"
          className="ml-icon-button ml-icon-delete"
          onClick={() => onExcluir(m)}
          title="Excluir máquina"
          aria-label={`Excluir ${m.nome_maquina}`}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points="3 6 5 6 21 6" />
            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
          </svg>
        </button>
      </div>
    </div>
  );
}
