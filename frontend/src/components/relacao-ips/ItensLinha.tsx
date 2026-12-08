import { extrairIps } from './enderecoIp';
import type { StatusRegistro } from './statusRede';
import { formatarData } from '../../utils/formatters';

interface IpMaquinaProps {
  ip?: string | null;
  copiado: boolean;
  onCopiar: (ip: string) => void;
  status?: StatusRegistro;
}

function PontoSituacao({ status }: { status?: StatusRegistro }) {
  const situacao = status?.situacao ?? 'desconhecido';
  const ultima = status?.ultima_resposta_em
    ? ` Última resposta: ${formatarData(status.ultima_resposta_em)}.`
    : '';
  const texto = {
    online: 'Online',
    offline: `Sem resposta ao ping nem às portas.${ultima || ' Nunca respondeu.'}`,
    desconhecido: 'Ainda não verificado',
    sem_ip: 'Sem IP',
  }[situacao];

  return <span className={`ml-dot ml-dot-${situacao}`} role="img" aria-label={texto} title={texto} />;
}

/** Segunda linha da primeira coluna: IPs copiáveis, ou o texto do campo (ex.: nome da rede Wi-Fi). */
export function IpLinha({ ip, copiado, onCopiar, status }: IpMaquinaProps) {
  const enderecos = extrairIps(ip);
  if (enderecos.length === 0) {
    return (
      <span className="ml-secondary" title={ip || undefined}>
        {ip || 'Sem IP'}
      </span>
    );
  }

  const conflitos = status?.conflitos ?? [];
  return (
    <span className="ml-ip-line">
      <PontoSituacao status={status} />
      {enderecos.map((endereco) => (
        <button
          key={endereco}
          type="button"
          className="ml-ip-text"
          onClick={() => onCopiar(endereco)}
          title="Clique para copiar o IP"
        >
          <code>{endereco}</code>
          <span className="ml-ip-copy">{copiado ? '✓' : '⧉'}</span>
        </button>
      ))}
      {conflitos.length > 0 && (
        <span
          className="ml-conflito"
          title={conflitos.map((c) => `${c.ip} também em ${c.nome}`).join('\n')}
        >
          IP repetido
        </span>
      )}
    </span>
  );
}

export function BotaoPing({ ip, onClick }: { ip: string; onClick: () => void }) {
  return (
    <button type="button" className="ml-ping" onClick={onClick} title={`Disparar teste de ping contínuo em ${ip}`}>
      Ping
    </button>
  );
}

interface BotoesEdicaoProps {
  nome: string;
  onEditar: () => void;
  onExcluir: () => void;
}

export function BotoesEdicao({ nome, onEditar, onExcluir }: BotoesEdicaoProps) {
  return (
    <>
      <button type="button" className="ml-icon-button" onClick={onEditar} title="Editar" aria-label={`Editar ${nome}`}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
        </svg>
      </button>
      <button
        type="button"
        className="ml-icon-button ml-icon-delete"
        onClick={onExcluir}
        title="Excluir"
        aria-label={`Excluir ${nome}`}
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polyline points="3 6 5 6 21 6" />
          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
        </svg>
      </button>
    </>
  );
}
