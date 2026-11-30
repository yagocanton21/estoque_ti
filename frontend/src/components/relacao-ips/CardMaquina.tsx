import type { Maquina } from './types';
import { BotaoPing, BotoesEdicao, IpLinha } from './ItensLinha';
import { ehEnderecoIp } from './enderecoIp';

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
        <IpLinha ip={m.ip} copiado={ipCopiadoId === m.id} onCopiar={(ip) => onCopiarIp(ip, m.id)} />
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
            {onPing && <BotaoPing ip={m.ip!} onClick={() => onPing(m.nome_maquina, m.ip!)} />}
          </>
        )}
        <BotoesEdicao nome={m.nome_maquina} onEditar={() => onEditar(m)} onExcluir={() => onExcluir(m)} />
      </div>
    </div>
  );
}
