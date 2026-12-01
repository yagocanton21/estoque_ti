import type { Equipamento } from './types';
import { BotaoPing, BotoesEdicao, IpLinha } from './ItensLinha';
import { extrairIps } from './enderecoIp';
import type { StatusRegistro } from './statusRede';

interface CardEquipamentoProps {
  status?: StatusRegistro;
  equipamento: Equipamento;
  ipCopiadoId: number | null;
  onCopiarIp: (ip: string, id: number) => void;
  onPing?: (nome: string, ip: string) => void;
  onEditar: (eq: Equipamento) => void;
  onExcluir: (eq: Equipamento) => void;
}

export function CardEquipamento({
  equipamento: eq,
  status,
  ipCopiadoId,
  onCopiarIp,
  onPing,
  onEditar,
  onExcluir,
}: CardEquipamentoProps) {
  // com dois endereços no campo, o ping usa o primeiro
  const [ip] = extrairIps(eq.ip);

  return (
    <div className="machine-list-row">
      <div className="ml-cell ml-machine">
        <strong className="ml-primary" title={eq.nome}>
          {eq.nome}
        </strong>
        <IpLinha status={status} ip={eq.ip} copiado={ipCopiadoId === eq.id} onCopiar={(ip) => onCopiarIp(ip, eq.id)} />
      </div>

      <div className="ml-cell">
        <span className="ml-primary ml-regular" title={eq.modelo || ''}>
          {eq.modelo || <span className="ml-muted">—</span>}
        </span>
        <span className="ml-secondary ml-mac" title={eq.mac || undefined}>{eq.mac || '—'}</span>
      </div>

      <div className="ml-cell ml-setor">
        <span className="ml-primary ml-regular" title={eq.local || ''}>
          {eq.local || <span className="ml-muted">—</span>}
        </span>
      </div>

      <div className="ml-cell">
        <span className="ml-notes" title={eq.observacoes || ''}>
          {eq.observacoes || '—'}
        </span>
      </div>

      <div className="ml-cell ml-actions">
        {onPing && ip && <BotaoPing ip={ip} onClick={() => onPing(eq.nome, ip)} />}
        <BotoesEdicao nome={eq.nome} onEditar={() => onEditar(eq)} onExcluir={() => onExcluir(eq)} />
      </div>
    </div>
  );
}
