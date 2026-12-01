interface CampoQuantidadeProps {
  id: string;
  rotulo: string;
  valor: number;
  minimo?: number;
  ajuda?: string;
  onChange: (valor: number) => void;
}

/** Campo numérico com botões de menos e mais. */
export function CampoQuantidade({ id, rotulo, valor, minimo = 0, ajuda, onChange }: CampoQuantidadeProps) {
  return (
    <div className="form-field">
      <label htmlFor={id}>{rotulo}</label>
      <div className="quantidade-controle">
        <button type="button" onClick={() => onChange(Math.max(minimo, valor - 1))} disabled={valor <= minimo} aria-label={`Diminuir: ${rotulo}`}>
          −
        </button>
        <input
          id={id}
          type="number"
          value={valor}
          onChange={(evento) => onChange(Number(evento.target.value))}
          required
          min={minimo}
          step="1"
          inputMode="numeric"
        />
        <button type="button" onClick={() => onChange(valor + 1)} aria-label={`Aumentar: ${rotulo}`}>
          +
        </button>
      </div>
      {ajuda && <small>{ajuda}</small>}
    </div>
  );
}
