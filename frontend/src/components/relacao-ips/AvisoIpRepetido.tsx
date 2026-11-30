import { useEffect, useState } from 'react';
import axios from 'axios';
import { extrairIps } from './enderecoIp';
import type { Categoria, Conflito } from './statusRede';

interface AvisoIpRepetidoProps {
  ip: string;
  categoria: Categoria;
  /** Registro em edição, que não conta como repetido. */
  id?: number;
}

/** Avisa, sem impedir o cadastro, que o endereço digitado já está em uso. */
export function AvisoIpRepetido({ ip, categoria, id }: AvisoIpRepetidoProps) {
  const enderecos = extrairIps(ip).join(', ');
  const [resultado, setResultado] = useState<{ chave: string; conflitos: Conflito[] }>({ chave: '', conflitos: [] });

  useEffect(() => {
    if (!enderecos) return;
    let ativo = true;
    const timer = window.setTimeout(async () => {
      try {
        const res = await axios.get<Conflito[]>('/api/rede/conflitos', { params: { ip: enderecos, categoria, id } });
        if (ativo) setResultado({ chave: enderecos, conflitos: res.data });
      } catch (err) {
        console.error('Erro ao verificar IP repetido:', err);
      }
    }, 400);
    return () => {
      ativo = false;
      window.clearTimeout(timer);
    };
  }, [enderecos, categoria, id]);

  // ignora o resultado de um endereço que já foi alterado
  if (!enderecos || resultado.chave !== enderecos || resultado.conflitos.length === 0) return null;

  return (
    <span className="ip-conflito-aviso" role="alert">
      {resultado.conflitos.map((c) => (
        <span key={`${c.ip}-${c.categoria}-${c.id}`}>
          O IP {c.ip} já está em {c.categoria === 'maquina' ? 'máquina' : 'equipamento'} <strong>{c.nome}</strong>.
        </span>
      ))}
      <span>Você pode salvar mesmo assim.</span>
    </span>
  );
}
